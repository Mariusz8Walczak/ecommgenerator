// Production server for the storefront (`pnpm start`). Same stack as react-router-serve - express, compression and
// @react-router/express, resolved through @react-router/serve, so no extra dependencies - plus `trust proxy`.
// Why: behind a TLS-terminating proxy (Caddy, nginx, a load balancer) the app receives plain HTTP. Without trust proxy
// Express builds request.url as http://<host>, the browser sends Origin: https://<host>, and React Router's action CSRF
// check rejects every form action (cart add/update/remove -> 400). With it, X-Forwarded-Proto/Host are honoured, but
// only from the addresses in TRUST_PROXY (default: loopback and private ranges, i.e. a proxy on the same host or the
// same Docker network). TRUST_PROXY=false turns it off; any value Express accepts for "trust proxy" works.
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

process.env.NODE_ENV = process.env.NODE_ENV ?? "production";

const fromApp = createRequire(import.meta.url);
const fromServe = createRequire(fromApp.resolve("@react-router/serve/package.json"));
const express = fromServe("express");
const compression = fromServe("compression");
const { createRequestHandler } = fromServe("@react-router/express");

const client = fileURLToPath(new URL("./build/client/", import.meta.url));
const build = await import(pathToFileURL(fileURLToPath(new URL("./build/server/index.js", import.meta.url))).href);
const port = Number(process.env.PORT ?? 3000);
const trust = process.env.TRUST_PROXY ?? "loopback, uniquelocal";

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", trust === "false" ? false : trust === "true" ? true : trust);
app.use(compression());
app.use("/assets", express.static(`${client}assets`, { immutable: true, maxAge: "1y" }));
app.use(express.static(client, { maxAge: "1h" }));
app.all("*", createRequestHandler({ build, mode: process.env.NODE_ENV }));

const server = process.env.HOST ? app.listen(port, process.env.HOST, listening) : app.listen(port, listening);
function listening() {
  console.log(`[storefront] http://localhost:${port}`);
}
for (const signal of ["SIGTERM", "SIGINT"]) process.once(signal, () => server.close());
