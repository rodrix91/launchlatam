// LaunchLatam API v1 entry point. Routes, validation and handlers live in ./lib.js
// (workerd only accepts handler objects as named exports of the main module).
import { handle, runHealth } from "./lib.js";
export default {
  fetch: (request, env) => handle(request, env || {}),
  // Cron (wrangler.toml [triggers]): health check of site pages, Whop checkouts and D1; results + audit event in D1.
  scheduled: (controller, env, ctx) => ctx.waitUntil(runHealth(env)),
};
