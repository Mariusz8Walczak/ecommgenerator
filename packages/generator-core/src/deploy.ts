import type { Manifest } from "@ecomm/manifest";
import { readmeLanguage } from "@ecomm/docs-gen";
import type { ShopContext } from "./context.js";
import { adapterFor } from "./version.js";

/**
 * Own-server deploy kit and LICENSE (ECOMMGEN-182). Every file here is a user-owned seed: written once when
 * missing, kept by `generate --force`, ignored by `verify`. Content depends only on the manifest.
 */

export const DEPLOY_FILES = [".dockerignore", "Dockerfile", "deploy/Caddyfile", "deploy/docker-compose.yml", "docs/deploy.md"] as const;

/** Pinned images (bump = new generator version). */
const NODE_IMAGE = "node:22-alpine";
const CADDY_IMAGE = "caddy:2.11.7-alpine";

const known = (v: unknown): boolean => v !== undefined && v !== null && v !== "unknown" && v !== "";

export function wantsDeployKit(m: Manifest): boolean {
  return m.infra.deploy === "docker-caddy";
}

export function wantsLicense(m: Manifest): boolean {
  const l = m.project.license;
  return !!l && known(l.spdx) && known(l.holder) && known(l.year);
}

export function licenseText(m: Manifest): string {
  const l = m.project.license!;
  const line = `Copyright (c) ${String(l.year)} ${String(l.holder)}`;
  if (l.spdx === "proprietary") {
    return [line, "", "All rights reserved. This source code is proprietary and confidential. No license is granted to use,", "copy, modify or distribute it without the prior written permission of the copyright holder.", ""].join("\n");
  }
  return [
    "MIT License",
    "",
    line,
    "",
    "Permission is hereby granted, free of charge, to any person obtaining a copy",
    'of this software and associated documentation files (the "Software"), to deal',
    "in the Software without restriction, including without limitation the rights",
    "to use, copy, modify, merge, publish, distribute, sublicense, and/or sell",
    "copies of the Software, and to permit persons to whom the Software is",
    "furnished to do so, subject to the following conditions:",
    "",
    "The above copyright notice and this permission notice shall be included in all",
    "copies or substantial portions of the Software.",
    "",
    'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR',
    "IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,",
    "FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE",
    "AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER",
    "LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,",
    "OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE",
    "SOFTWARE.",
    "",
  ].join("\n");
}

const SEED = "User-owned file (owner: user in ecomm.lock.json): written once by the generator, kept by `ecomm generate --force`, ignored by `ecomm verify`.";

export function dockerignore(): string {
  return [`# ${SEED}`, "# Keeps secrets and local build output out of the image.", "**/node_modules", "**/build", "**/.react-router", ".env", ".env.*", "!.env.example", ".git", ".lighthouseci", "docs/reports", "*.log", ""].join("\n");
}

function backendEnv(ctx: ShopContext): { mock: boolean; vars: string } {
  const adapter = adapterFor(ctx.platform.id).id;
  if (adapter === "shopify") return { mock: true, vars: "SHOPIFY_STORE_DOMAIN, SHOPIFY_STOREFRONT_TOKEN, SHOPIFY_STOREFRONT_TOKEN_TYPE" };
  if (adapter === "woocommerce") return { mock: false, vars: "WOO_STORE_API_URL" };
  return { mock: true, vars: "" };
}

export function dockerfile(ctx: ShopContext): string {
  const { mock, vars } = backendEnv(ctx);
  return [
    "# syntax=docker/dockerfile:1",
    `# Own-server image for the ${ctx.manifest.project.name} SSR storefront (React Router v7).`,
    `# ${SEED}`,
    mock ? (vars ? `# Without ${vars.split(", ").slice(0, 2).join(" / ")} the storefront runs on the built-in mock catalogue.` : "# The storefront runs on the built-in mock catalogue.") : `# Runtime configuration: ${vars} (env_file in deploy/docker-compose.yml).`,
    "",
    `ARG NODE_IMAGE=${NODE_IMAGE}`,
    "",
    "# ---- build: install the workspace and build the SSR bundle ----",
    "FROM ${NODE_IMAGE} AS build",
    "ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true",
    "RUN corepack enable",
    "WORKDIR /repo",
    "COPY . .",
    "RUN pnpm install --frozen-lockfile \\",
    " && pnpm build \\",
    " && pnpm --filter=storefront --prod deploy /prod \\",
    " && cp -r storefront/build /prod/build",
    "",
    "# ---- runtime: production dependencies + build output only ----",
    "FROM ${NODE_IMAGE} AS runtime",
    "ENV NODE_ENV=production PORT=3000 HOST=0.0.0.0",
    "WORKDIR /app",
    "COPY --from=build --chown=node:node /prod/package.json ./package.json",
    "COPY --from=build --chown=node:node /prod/node_modules ./node_modules",
    "COPY --from=build --chown=node:node /prod/build ./build",
    "COPY --from=build --chown=node:node /repo/storefront/server.mjs ./server.mjs",
    "USER node",
    "EXPOSE 3000",
    "HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \\",
    "  CMD wget -q --spider http://127.0.0.1:3000/ || exit 1",
    'CMD ["node", "server.mjs"]',
    "",
  ].join("\n");
}

export function composeFile(ctx: ShopContext): string {
  const slug = ctx.manifest.project.slug;
  const { mock } = backendEnv(ctx);
  return [
    `# Own-server deployment: storefront (SSR${mock ? ", mock mode by default" : ""}) behind Caddy with automatic HTTPS.`,
    `# ${SEED}`,
    "# Usage, from the repo root:",
    "#   DOMAIN=shop.example.com docker compose -f deploy/docker-compose.yml up -d --build",
    "# See docs/deploy.md.",
    `name: ${slug}`,
    "",
    "services:",
    "  storefront:",
    "    build:",
    "      context: ..",
    "      dockerfile: Dockerfile",
    `    image: ${slug}:latest`,
    "    restart: unless-stopped",
    "    environment:",
    "      NODE_ENV: production",
    '      PORT: "3000"',
    ...(mock ? ["      # Live backend mode (optional): put the variables in ../.env and uncomment env_file.", "    # env_file: ../.env"] : ["    env_file: ../.env"]),
    "    expose:",
    '      - "3000"',
    "    read_only: true",
    "    tmpfs:",
    "      - /tmp",
    "    security_opt:",
    "      - no-new-privileges:true",
    "",
    "  caddy:",
    `    image: ${CADDY_IMAGE}`,
    "    restart: unless-stopped",
    "    depends_on:",
    "      storefront:",
    "        condition: service_healthy",
    "    environment:",
    "      DOMAIN: ${DOMAIN:?set DOMAIN, e.g. DOMAIN=shop.example.com}",
    "    ports:",
    '      - "${HTTP_PORT:-80}:80"',
    '      - "${HTTPS_PORT:-443}:443"',
    '      - "${HTTPS_PORT:-443}:443/udp"',
    "    volumes:",
    "      - ./Caddyfile:/etc/caddy/Caddyfile:ro",
    "      - caddy_data:/data",
    "      - caddy_config:/config",
    "",
    "volumes:",
    "  caddy_data:",
    "  caddy_config:",
    "",
  ].join("\n");
}

/**
 * CSP for the SSR storefront, per adapter. script-src needs 'unsafe-inline': React Router streams inline hydration
 * scripts and the consent banner hides itself with an inline script before paint; a proxy cannot add per-request
 * nonces (a nonce from the storefront's entry.server is the planned replacement). img-src: Shopify serves product images
 * from its CDN; a WooCommerce backend lives on a domain the manifest may not know, so https: there. form-action allows
 * https: because a no-JS checkout POST redirects to the platform or the payment gateway.
 */
export function contentSecurityPolicy(adapter: string): string {
  const img = adapter === "shopify" ? "img-src 'self' data: https://cdn.shopify.com" : adapter === "woocommerce" ? "img-src 'self' data: https:" : "img-src 'self' data:";
  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    img,
    "font-src 'self' data:",
    "connect-src 'self'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https:",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ].join("; ");
}

export function caddyfile(ctx: ShopContext): string {
  return [
    `# ${SEED}`,
    "# Caddy obtains and renews the TLS certificate for {$DOMAIN} automatically (Let's Encrypt / ZeroSSL).",
    "# DOMAIN=localhost uses Caddy's local CA instead.",
    "{$DOMAIN} {",
    "\tencode zstd gzip",
    "",
    "\theader {",
    '\t\tStrict-Transport-Security "max-age=31536000"',
    '\t\tX-Content-Type-Options "nosniff"',
    '\t\tReferrer-Policy "strict-origin-when-cross-origin"',
    '\t\tX-Frame-Options "DENY"',
    '\t\tPermissions-Policy "camera=(), microphone=(), geolocation=()"',
    '\t\tCross-Origin-Opener-Policy "same-origin"',
    `\t\tContent-Security-Policy "${contentSecurityPolicy(adapterFor(ctx.platform.id).id)}"`,
    "\t\t-Server",
    "\t}",
    "",
    "\t@assets path /assets/*",
    '\theader @assets Cache-Control "public, max-age=31536000, immutable"',
    "",
    "\treverse_proxy storefront:3000",
    "}",
    "",
  ].join("\n");
}

export function deployDoc(ctx: ShopContext): string {
  const m = ctx.manifest;
  const slug = m.project.slug;
  const { mock, vars } = backendEnv(ctx);
  if (readmeLanguage(m) === "en") {
    return [
      `# Deploying ${m.project.name} on your own server`,
      "",
      `> ${SEED}`,
      "> The same applies to `Dockerfile`, `.dockerignore` and `deploy/`.",
      "",
      "The storefront is a React Router v7 SSR app. It runs as one Node container behind [Caddy](https://caddyserver.com/), which terminates TLS and obtains/renews the certificate automatically.",
      mock ? "With no environment variables it serves the built-in **mock catalogue** (synthetic data) — no backend and no secrets needed." : `It needs the ${ctx.platform.name} backend: set ${vars} in \`.env\` (names in \`.env.example\`).`,
      "",
      "| Piece | File | Notes |",
      "|---|---|---|",
      `| Image | \`Dockerfile\` | multi-stage, \`${NODE_IMAGE}\`, non-root \`node\` user, \`HEALTHCHECK\` on \`/\`; runs \`storefront/server.mjs\`, which trusts \`X-Forwarded-Proto\` from private addresses (\`TRUST_PROXY\`) so form actions pass React Router's origin check behind Caddy |`,
      "| Stack | `deploy/docker-compose.yml` | `storefront` (port 3000, internal only, read-only FS) + `caddy` (80/443) |",
      "| Proxy | `deploy/Caddyfile` | automatic HTTPS for `$DOMAIN`, gzip/zstd, HSTS, Content-Security-Policy and other security headers, immutable cache for `/assets/*` |",
      "",
      "## 1. Prepare a fresh Ubuntu server (22.04 / 24.04)",
      "",
      "```bash",
      "curl -fsSL https://get.docker.com | sudo sh",
      'sudo usermod -aG docker "$USER" && newgrp docker',
      "sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && sudo ufw allow 443/udp",
      "sudo ufw --force enable",
      "```",
      "",
      "DNS: point an `A` (and `AAAA`, if the server has IPv6) record of your domain to the server **before** the first start — Caddy needs it for the ACME challenge.",
      "",
      "## 2. Start",
      "",
      "```bash",
      `git clone <repository-url> ${slug} && cd ${slug}`,
      "DOMAIN=shop.example.com docker compose -f deploy/docker-compose.yml up -d --build",
      "docker compose -f deploy/docker-compose.yml ps        # storefront must be \"healthy\"",
      "curl -I https://shop.example.com/",
      "```",
      "",
      "To avoid typing `DOMAIN` every time, put `DOMAIN=shop.example.com` into `deploy/.env` (git-ignored).",
      "",
      "## 3. Update",
      "",
      "```bash",
      "git pull",
      "docker compose -f deploy/docker-compose.yml up -d --build",
      "docker image prune -f",
      "```",
      "",
      ...(mock && vars
        ? ["## 4. Live backend mode (optional)", "", `Mock mode is the default. To connect the live store, create \`.env\` in the repo root with ${vars} (see \`.env.example\`), uncomment \`env_file: ../.env\` in \`deploy/docker-compose.yml\` and run \`up -d\` again. Never commit \`.env\`.`, ""]
        : []),
      "## Local check without a domain",
      "",
      "```bash",
      `docker build -t ${slug}:local . && docker run --rm -p 5185:3000 ${slug}:local     # http://localhost:5185`,
      "DOMAIN=localhost HTTP_PORT=5187 HTTPS_PORT=5188 docker compose -f deploy/docker-compose.yml up -d --build",
      "curl -k https://localhost:5188/",
      "```",
      "",
      "## Troubleshooting",
      "",
      "- `docker compose logs caddy` — certificate errors usually mean DNS does not point to the server yet or port 80/443 is blocked.",
      "- Content-Security-Policy violations show in the browser console; extend the policy in `deploy/Caddyfile` when you add a third-party script (analytics, chat).",
      "- Caddy keeps certificates in the `caddy_data` volume; do not delete it on updates (Let's Encrypt rate limits).",
      "",
    ].join("\n");
  }
  return [
    `# Wdrożenie ${m.project.name} na własny serwer`,
    "",
    "> Plik użytkownika (`owner: user` w `ecomm.lock.json`): generator tworzy go raz, `ecomm generate --force` go nie nadpisuje, `ecomm verify` go pomija.",
    "> To samo dotyczy `Dockerfile`, `.dockerignore` i `deploy/`.",
    "",
    "Storefront to aplikacja SSR React Router v7. Działa jako jeden kontener Node za [Caddy](https://caddyserver.com/), który obsługuje TLS i sam odnawia certyfikat.",
    mock ? "Bez zmiennych środowiskowych serwuje wbudowany **katalog mock** (dane syntetyczne)." : `Wymaga backendu ${ctx.platform.name}: ustaw ${vars} w \`.env\` (nazwy w \`.env.example\`).`,
    "",
    "| Element | Plik | Uwagi |",
    "|---|---|---|",
    `| Obraz | \`Dockerfile\` | wieloetapowy, \`${NODE_IMAGE}\`, użytkownik \`node\` (bez roota), \`HEALTHCHECK\` na \`/\`; uruchamia \`storefront/server.mjs\`, który ufa \`X-Forwarded-Proto\` z adresów prywatnych (\`TRUST_PROXY\`), więc akcje formularzy przechodzą kontrolę origin React Router za Caddy |`,
    "| Stos | `deploy/docker-compose.yml` | `storefront` (port 3000, tylko wewnętrznie, FS tylko do odczytu) + `caddy` (80/443) |",
    "| Proxy | `deploy/Caddyfile` | automatyczny HTTPS dla `$DOMAIN`, gzip/zstd, HSTS, Content-Security-Policy i inne nagłówki, cache `/assets/*` |",
    "",
    "## 1. Serwer (Ubuntu 22.04 / 24.04)",
    "",
    "```bash",
    "curl -fsSL https://get.docker.com | sudo sh",
    'sudo usermod -aG docker "$USER" && newgrp docker',
    "sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && sudo ufw allow 443/udp",
    "sudo ufw --force enable",
    "```",
    "",
    "DNS: rekord `A` (i `AAAA` przy IPv6) domeny musi wskazywać serwer **przed** pierwszym startem — Caddy potrzebuje go do wyzwania ACME.",
    "",
    "## 2. Start",
    "",
    "```bash",
    `git clone <adres-repozytorium> ${slug} && cd ${slug}`,
    "DOMAIN=sklep.example.pl docker compose -f deploy/docker-compose.yml up -d --build",
    "docker compose -f deploy/docker-compose.yml ps        # storefront musi być \"healthy\"",
    "```",
    "",
    "`DOMAIN=…` można wpisać do `deploy/.env` (ignorowany przez git).",
    "",
    "## 3. Aktualizacja",
    "",
    "```bash",
    "git pull && docker compose -f deploy/docker-compose.yml up -d --build && docker image prune -f",
    "```",
    "",
    "## Problemy",
    "",
    "- `docker compose logs caddy` — błędy certyfikatu to zwykle DNS, który jeszcze nie wskazuje serwera, albo zablokowany port 80/443.",
    "- Naruszenia Content-Security-Policy widać w konsoli przeglądarki; po dodaniu skryptu zewnętrznego (analityka, czat) rozszerz politykę w `deploy/Caddyfile`.",
    "",
  ].join("\n");
}
