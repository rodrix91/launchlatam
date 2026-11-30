// LaunchLatam API v1 entry point. Routes, validation and handlers live in ./lib.js
// (workerd only accepts handler objects as named exports of the main module).
import { handle } from "./lib.js";
export default { fetch: (request, env) => handle(request, env || {}) };
