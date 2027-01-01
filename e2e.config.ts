import type { E2EConfig } from "e2e";
import { web } from "@e2e-dev/web";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";

// `bun run walk:local` writes this ignored file: the URL and the sign-in code. Without it the config fails: a fallback
// would open somebody else's copy. `e2e mcp` can run in another folder, and loads the config for every session, so
// each load overwrites.
Object.assign(process.env, parseEnv(readFileSync(join(import.meta.dirname, ".env.e2e"), "utf8")));

const app = { url: process.env.APP_URL! };

// The browser walk's two sizes. Each session opens with tests/open.e2e.ts.
export default {
  targets: [
    { name: "desktop", engine: web({ viewport: { width: 1440, height: 900 } }), app },
    { name: "mobile", engine: web({ viewport: { width: 390, height: 844 } }), app },
  ],
  secrets: {
    // The seeded accounts' fixed sign-in code, new for each local copy. A plain secret, because
    // e2e lets a `password` secret go only into a password field, and this one goes into a one-time-code field.
    "sign-in-code": () => process.env.TEST_OTP_CODE ?? "",
  },
} satisfies E2EConfig;
