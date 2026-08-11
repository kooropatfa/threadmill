#!/usr/bin/env node
// traktor-panel.mjs — DEPRECATED alias of threadmill-panel.mjs. Was a symlink to it; now a shim, so
// that the deprecation is VISIBLE (a symlink is silent and looks like a second, equal entrypoint).
// Kept only for the traktor→threadmill transition window — rr5 deletes this file. Delegation is a
// plain import, not a re-exec: threadmill-panel.mjs boots its server at module top level and reads
// its own paths from `import.meta.url`, so importing it here starts exactly the same one server.
console.error("traktor-panel.mjs is deprecated — run threadmill-panel.mjs instead (same server, same port).");
await import("./threadmill-panel.mjs");
