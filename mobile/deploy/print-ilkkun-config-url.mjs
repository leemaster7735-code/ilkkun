#!/usr/bin/env node
/** deploy/ 에서 실행할 때 — 구현은 server/print-ilkkun-config-url.mjs */
await import(new URL('../server/print-ilkkun-config-url.mjs', import.meta.url));
