/**
 * Minimal Shopify Admin GraphQL client: plain fetch, no SDK.
 * - API version pinned (ADMIN_API_VERSION), endpoint https://{shop}.myshopify.com/admin/api/{version}/graphql.json
 * - auth: X-Shopify-Access-Token. The token is SHOPIFY_ADMIN_ACCESS_TOKEN, or - for Dev Dashboard apps - exchanged
 *   from SHOPIFY_CLIENT_ID + SHOPIFY_CLIENT_SECRET with the client credentials grant (token valid 24 h).
 * - rate limits: calculated query cost, leaky bucket (extensions.cost.throttleStatus). THROTTLED errors and HTTP 429
 *   are retried after the time the bucket needs to refill; 5xx/network errors are retried with backoff.
 */

export const ADMIN_API_VERSION = "2026-10";

export interface ThrottleStatus {
  maximumAvailable: number;
  currentlyAvailable: number;
  restoreRate: number;
}

export interface GraphQLError {
  message: string;
  extensions?: { code?: string; [k: string]: unknown };
}

interface GraphQLResponse<T> {
  data?: T;
  errors?: GraphQLError[];
  extensions?: { cost?: { requestedQueryCost?: number; actualQueryCost?: number | null; throttleStatus?: ThrottleStatus } };
}

export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{
  ok: boolean;
  status: number;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
  text(): Promise<string>;
}>;

export interface AdminClientOptions {
  /** e.g. "my-store.myshopify.com" (https:// and trailing slash are tolerated, "my-store" alone too). */
  storeDomain: string;
  accessToken?: string;
  clientId?: string;
  clientSecret?: string;
  /** Overrides the GraphQL endpoint (tests / the local fake). The OAuth token endpoint uses its origin. */
  apiUrl?: string;
  fetch?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
  maxRetries?: number;
  log?: (msg: string) => void;
}

export class AdminApiError extends Error {
  readonly errors: GraphQLError[];
  constructor(message: string, errors: GraphQLError[] = []) {
    super(message);
    this.name = "AdminApiError";
    this.errors = errors;
  }
}

export function normalizeDomain(raw: string): string {
  const d = raw.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (!d) throw new Error("SHOPIFY_STORE_DOMAIN is empty");
  return d.includes(".") ? d : `${d}.myshopify.com`;
}

export class AdminClient {
  readonly endpoint: string;
  private readonly tokenUrl: string;
  private readonly opts: AdminClientOptions;
  private readonly doFetch: FetchLike;
  private readonly sleep: (ms: number) => Promise<void>;
  private token: string | undefined;
  private tokenExpiresAt = 0;
  /** Last known bucket state, used to pace requests before the bucket runs dry. */
  throttle: ThrottleStatus | undefined;
  requests = 0;

  constructor(opts: AdminClientOptions) {
    this.opts = opts;
    const domain = normalizeDomain(opts.storeDomain);
    this.endpoint = opts.apiUrl ?? `https://${domain}/admin/api/${ADMIN_API_VERSION}/graphql.json`;
    this.tokenUrl = `${new URL(this.endpoint).origin}/admin/oauth/access_token`;
    this.doFetch = opts.fetch ?? (globalThis.fetch as unknown as FetchLike);
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.token = opts.accessToken || undefined;
    if (!this.token && !(opts.clientId && opts.clientSecret)) {
      throw new Error("Set SHOPIFY_ADMIN_ACCESS_TOKEN, or SHOPIFY_CLIENT_ID + SHOPIFY_CLIENT_SECRET (Dev Dashboard app, client credentials grant).");
    }
  }

  static fromEnv(env: NodeJS.ProcessEnv = process.env, extra: Partial<AdminClientOptions> = {}): AdminClient {
    const storeDomain = env["SHOPIFY_STORE_DOMAIN"] ?? "";
    if (!storeDomain) throw new Error("SHOPIFY_STORE_DOMAIN is not set (e.g. my-store.myshopify.com) - see .env.example");
    return new AdminClient({
      storeDomain,
      accessToken: env["SHOPIFY_ADMIN_ACCESS_TOKEN"],
      clientId: env["SHOPIFY_CLIENT_ID"],
      clientSecret: env["SHOPIFY_CLIENT_SECRET"],
      apiUrl: env["SHOPIFY_ADMIN_API_URL"] || undefined,
      ...extra,
    });
  }

  private async accessToken(): Promise<string> {
    if (this.opts.accessToken) return this.opts.accessToken;
    if (this.token && Date.now() < this.tokenExpiresAt - 60_000) return this.token;
    const res = await this.doFetch(this.tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({ grant_type: "client_credentials", client_id: this.opts.clientId!, client_secret: this.opts.clientSecret! }).toString(),
    });
    if (!res.ok) throw new AdminApiError(`Client credentials grant failed: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
    const j = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!j.access_token) throw new AdminApiError("Client credentials grant returned no access_token");
    this.token = j.access_token;
    this.tokenExpiresAt = Date.now() + (j.expires_in ?? 86399) * 1000;
    return this.token;
  }

  /** Runs one named operation; returns `data` or throws AdminApiError (userErrors are the caller's business). */
  async request<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
    const max = this.opts.maxRetries ?? 8;
    let lastError = "";
    for (let attempt = 0; attempt <= max; attempt++) {
      await this.pace();
      let res: Awaited<ReturnType<FetchLike>>;
      try {
        this.requests++;
        res = await this.doFetch(this.endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json", "X-Shopify-Access-Token": await this.accessToken() },
          body: JSON.stringify({ query, variables }),
        });
      } catch (e) {
        lastError = `network: ${(e as Error).message}`;
        await this.sleep(backoff(attempt));
        continue;
      }
      if (res.status === 429) {
        const after = Number(res.headers.get("Retry-After") ?? "1");
        lastError = "HTTP 429";
        await this.sleep(Math.max(1, Number.isFinite(after) ? after : 1) * 1000);
        continue;
      }
      if (res.status >= 500) {
        lastError = `HTTP ${res.status}`;
        await this.sleep(backoff(attempt));
        continue;
      }
      if (res.status === 401 || res.status === 403) {
        throw new AdminApiError(`Admin API refused the token (HTTP ${res.status}). Check the token and the app's access scopes. ${(await res.text()).slice(0, 300)}`);
      }
      if (!res.ok) throw new AdminApiError(`Admin API HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const body = (await res.json()) as GraphQLResponse<T>;
      const cost = body.extensions?.cost;
      if (cost?.throttleStatus) this.throttle = cost.throttleStatus;
      const throttled = body.errors?.some((e) => e.extensions?.code === "THROTTLED");
      if (throttled) {
        const t = this.throttle;
        const need = (cost?.requestedQueryCost ?? 50) - (t?.currentlyAvailable ?? 0);
        const wait = t && t.restoreRate > 0 ? Math.ceil((Math.max(need, 1) / t.restoreRate) * 1000) : 1000;
        lastError = "THROTTLED";
        this.opts.log?.(`throttled, waiting ${wait} ms`);
        await this.sleep(Math.max(wait, 250));
        continue;
      }
      if (body.errors?.length) {
        throw new AdminApiError(`GraphQL error: ${body.errors.map((e) => `${e.message}${e.extensions?.code ? ` [${e.extensions.code}]` : ""}`).join("; ")}`, body.errors);
      }
      if (!body.data) throw new AdminApiError("GraphQL response without data");
      return body.data;
    }
    throw new AdminApiError(`Admin API request failed after ${max + 1} attempts (${lastError})`);
  }

  /** Keep a reserve in the bucket so a burst of mutations never hits THROTTLED. */
  private async pace(): Promise<void> {
    const t = this.throttle;
    if (!t || t.restoreRate <= 0) return;
    const reserve = Math.min(200, t.maximumAvailable / 10);
    if (t.currentlyAvailable >= reserve) return;
    const wait = Math.ceil(((reserve - t.currentlyAvailable) / t.restoreRate) * 1000);
    this.throttle = { ...t, currentlyAvailable: reserve };
    await this.sleep(wait);
  }
}

function backoff(attempt: number): number {
  return Math.min(30_000, 500 * 2 ** attempt);
}

export interface UserError {
  field?: string[] | null;
  message: string;
  code?: string | null;
}

/** Throws when a mutation payload has userErrors (except codes listed in `allow`). */
export function assertNoUserErrors(op: string, errors: UserError[] | null | undefined, allow: string[] = []): void {
  const real = (errors ?? []).filter((e) => !(e.code && allow.includes(e.code)));
  if (real.length) {
    throw new AdminApiError(`${op}: ${real.map((e) => `${e.message}${e.field ? ` (${e.field.join(".")})` : ""}${e.code ? ` [${e.code}]` : ""}`).join("; ")}`);
  }
}
