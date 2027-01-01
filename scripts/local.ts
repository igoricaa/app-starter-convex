// The built app on this computer, with a throwaway Convex backend and the seeded accounts. `bun run walk:local` runs
// until Ctrl-C and writes the ignored .env.e2e for the browser walk. `bun run e2e` runs the Playwright test on it and
// stops. It works on a copy of this folder without its .env files, and takes no key from the shell, so it can't reach
// dev or production.
import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { createHash, randomBytes, randomInt } from "node:crypto";
import { once } from "node:events";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

// From https://github.com/get-convex/convex-backend/releases, which also shows the sha256 of each zip. Take a newer
// one when `convex` in package.json asks for it.
const BACKEND = "precompiled-2026-12-21-26984c6";
const SHA256: Record<string, string> = {
  "aarch64-apple-darwin": "8cd3d17bde397cea7fdd1e44e9ddba552c361b54491cdbd87f546044a6009f0a",
  "x86_64-apple-darwin": "4935aa60628ed4dbb14456b1921f56589eb70adfe1e8c332c92ad74e27c52caf",
  "aarch64-unknown-linux-gnu": "bb228c5c4645cc82b5ef0a59edb7ff3fd3649f23c8cbf0d18a27093f2bbd6b24",
  "x86_64-unknown-linux-gnu": "8020335d94d53b349d02deacf1e1e40e8789609f8daf8454822f5e5cfd61773e",
};

const root = join(import.meta.dirname, "..");
const serve = process.argv.includes("--serve");
const envFile = join(root, ".env.e2e");
const folder = mkdtempSync(join(tmpdir(), "app-local-"));
const app = join(folder, "app");
const target = join(folder, "convex.env");
// Children start from these alone, so a real key in a shell never reaches them. What they leave in TMPDIR goes too.
const base: Record<string, string> = { TMPDIR: folder };
for (const name of ["PATH", "HOME", "CI"]) {
  const value = process.env[name];
  if (value) base[name] = value;
}

const children: ChildProcess[] = [];
let stopping = false;
let isReady = false;
async function stop(code: number): Promise<never> {
  if (!stopping) {
    stopping = true;
    const running = children.filter((c) => c.pid && c.exitCode === null && !c.signalCode);
    const exits = running.map((child) => once(child, "exit"));
    for (const child of children) {
      try {
        process.kill(-child.pid!, "SIGKILL");
      } catch {
        // Nothing of its group runs any more.
      }
    }
    await Promise.all(exits);
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
    if (isReady) rmSync(envFile, { force: true });
    process.exit(code);
  }
  return new Promise(() => {});
}
// SIGHUP comes when the terminal is closed, and more than once.
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => void stop(serve ? 0 : 1));
}

function start(cwd: string, env: Record<string, string>, command: string, ...args: string[]) {
  if (stopping) throw new Error("Stopped.");
  // Each in a group of its own, so `stop` also ends what it started.
  const options = { cwd, env: { ...base, ...env }, stdio: "inherit", detached: true } as const;
  const child = spawn(command, args, options);
  children.push(child);
  return child;
}
async function run(...args: Parameters<typeof start>) {
  const [, , ...command] = args;
  const [code] = await once(start(...args), "exit");
  if (code !== 0) throw new Error(`${command.slice(0, 3).join(" ")} failed.`);
}
// `--env-file` makes Convex read its target from that file only.
const convex = (command: string, ...args: string[]) =>
  run(app, {}, "bunx", "convex", command, "--env-file", target, ...args);

/** A server that has to stay up: when it ends, all of it ends. */
function keep(...args: Parameters<typeof start>) {
  start(...args).once("exit", () => {
    if (stopping) return;
    console.error(`${args[2]} stopped.`);
    void stop(1);
  });
}
async function answers(url: string) {
  for (let tries = 0; tries < 240; tries++) {
    const isUp = await fetch(url).then(
      (response) => response.ok,
      () => false,
    );
    if (isUp) return;
    await sleep(250);
  }
  throw new Error(`${url} didn't answer in a minute.`);
}

async function freePort() {
  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  server.close();
  await once(server, "close");
  return port;
}

/** Convex's own backend program, kept where its command line keeps it. */
async function backendProgram() {
  const kept = join(homedir(), ".cache/convex/binaries", BACKEND);
  const program = join(kept, "convex-local-backend");
  if (existsSync(program)) return program;
  const cpu = process.arch === "arm64" ? "aarch64" : "x86_64";
  const system = `${cpu}-${process.platform === "darwin" ? "apple-darwin" : "unknown-linux-gnu"}`;
  const from = `https://github.com/get-convex/convex-backend/releases/download/${BACKEND}/convex-local-backend-${system}.zip`;
  const answer = await fetch(from);
  if (!answer.ok) throw new Error(`No Convex backend: HTTP ${answer.status} from ${from}`);
  const zip = Buffer.from(await answer.arrayBuffer());
  const sha256 = createHash("sha256").update(zip).digest("hex");
  if (sha256 !== SHA256[system]) throw new Error(`${from} has the wrong sha256: ${sha256}`);
  // Whole or not at all: another copy can look for it meanwhile.
  mkdirSync(kept, { recursive: true });
  const fresh = mkdtempSync(join(kept, "new-"));
  try {
    writeFileSync(join(fresh, "backend.zip"), zip);
    execFileSync("unzip", ["-q", "backend.zip"], { cwd: fresh, env: base });
    execFileSync("chmod", ["+x", "convex-local-backend"], { cwd: fresh, env: base });
    renameSync(join(fresh, "convex-local-backend"), program);
  } finally {
    rmSync(fresh, { recursive: true });
  }
  return program;
}

/** This folder as it is now, without what Git ignores and without .env files: Vite and Nitro read those by themselves. */
function copyApp() {
  const list = ["ls-files", "-z", "--cached", "--others", "--exclude-standard"];
  const files = execFileSync("git", list, { cwd: root, env: base, encoding: "utf8" }).split("\0");
  for (const file of files) {
    // Git lists another worktree inside this folder as `name/`.
    if (!file || file.endsWith("/") || /(^|\/)\.env/.test(file)) continue;
    if (!existsSync(join(root, file))) continue;
    mkdirSync(dirname(join(app, file)), { recursive: true });
    cpSync(join(root, file), join(app, file));
  }
  // The packages only: the build keeps its own work in node_modules/.nitro, and two copies must not share that.
  mkdirSync(join(app, "node_modules"));
  for (const name of readdirSync(join(root, "node_modules"))) {
    if (name.startsWith(".") && ![".bin", ".bun"].includes(name)) continue;
    symlinkSync(join(root, "node_modules", name), join(app, "node_modules", name));
  }
}

const writeEnv = (file: string, values: Record<string, string>) =>
  writeFileSync(
    file,
    Object.entries(values)
      .map(([name, value]) => `${name}=${value}\n`)
      .join(""),
    { mode: 0o600, flag: "wx" },
  );

try {
  if (serve && existsSync(envFile)) {
    throw new Error(".env.e2e is there, so a walk runs in this folder. If none does, delete it.");
  }
  copyApp();
  const [cloudPort, sitePort, webPort] = [await freePort(), await freePort(), await freePort()];
  const cloudUrl = `http://127.0.0.1:${cloudPort}`;
  const webUrl = `http://localhost:${webPort}`;
  const code = String(randomInt(100_000, 1_000_000));

  const program = await backendProgram();
  const name = ["--instance-name", "app-local"];
  const secret = ["--instance-secret", randomBytes(32).toString("hex")];
  const adminKey = execFileSync(program, ["keygen", "admin-key", ...name, ...secret], {
    env: base,
    encoding: "utf8",
  }).trim();
  writeEnv(target, { CONVEX_SELF_HOSTED_URL: cloudUrl, CONVEX_SELF_HOSTED_ADMIN_KEY: adminKey });
  const ports = ["--port", String(cloudPort), "--site-proxy-port", String(sitePort)];
  const storage = ["--local-storage", join(folder, "storage"), join(folder, "data.sqlite3")];
  const options = ["--interface", "127.0.0.1", "--disable-beacon", ...ports, ...name, ...secret];
  keep(folder, { RUST_LOG: "error" }, program, ...options, ...storage);

  // Every variable that convex/convex.config.ts requires.
  const settings = join(folder, "settings.env");
  writeEnv(settings, {
    SITE_URL: webUrl,
    BETTER_AUTH_SECRET: randomBytes(32).toString("base64"),
    TEST_OTP_CODE: code,
  });
  await answers(`${cloudUrl}/version`);
  const web = { VITE_CONVEX_URL: cloudUrl, VITE_CONVEX_SITE_URL: `http://127.0.0.1:${sitePort}` };
  await Promise.all([
    convex("env", "set", "--from-file", settings)
      .then(() => convex("deploy", "--typecheck", "disable", "--codegen", "disable"))
      .then(() => convex("run", "seed")),
    run(app, web, "bun", "run", "build"),
  ]);
  keep(app, { PORT: String(webPort), HOST: "localhost" }, "node", ".output/server/index.mjs");
  await answers(`${webUrl}/sign-in`);

  if (serve) {
    writeEnv(envFile, { APP_URL: webUrl, TEST_OTP_CODE: code, E2E_TELEMETRY_DISABLED: "1" });
    isReady = true;
    console.log(`Ready: ${webUrl}. The code is in .env.e2e. Ctrl-C stops it all.`);
  } else {
    await run(root, { BASE_URL: webUrl, TEST_OTP_CODE: code }, "bunx", "playwright", "test");
    await stop(0);
  }
} catch (error) {
  if (!stopping) console.error(error);
  await stop(1);
}
