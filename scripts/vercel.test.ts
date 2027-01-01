import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

const repo = mkdtempSync(join(tmpdir(), "vercel-"));
const env = { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: "/dev/null" };
const git = (...args: string[]) =>
  execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.test", ...args], {
    cwd: repo,
    env,
    encoding: "utf8",
  }).trim();

/** Commits one changed file and returns the commit. */
function commit(file: string) {
  mkdirSync(dirname(join(repo, file)), { recursive: true });
  writeFileSync(join(repo, file), String(Math.random()));
  git("add", ".");
  git("commit", "-qm", file);
  return git("rev-parse", "HEAD");
}
function status(script: string, vars: Record<string, string>) {
  const path = join(import.meta.dirname, script);
  return spawnSync("bash", [path], { cwd: repo, env: { ...env, ...vars } }).status;
}
const skips = (last: string, target = "production") =>
  status("vercel-skip.sh", { VERCEL_ENV: target, VERCEL_GIT_PREVIOUS_SHA: last }) === 0;

beforeAll(() => {
  git("init", "-q");
  commit("src/app.ts");
});
afterAll(() => rmSync(repo, { recursive: true }));

test("production is skipped only when nothing the app is built from changed", () => {
  const source = commit("src/app.ts");
  commit("README.md");
  commit("docs/picture.svg");
  commit("convex/account.test.ts");
  const docs = commit("tests/e2e/sign-in.spec.ts");
  expect(skips(source)).toBe(true);
  expect(skips(source, "preview")).toBe(false);

  commit("src/app.ts");
  expect(skips(docs)).toBe(false);
  // Since the last deployment, not since the last commit.
  commit("README.md");
  expect(skips(docs)).toBe(false);
});

test("a missing history and a redeploy of the same commit build", () => {
  const head = commit("README.md");
  expect(skips("")).toBe(false);
  expect(skips("0123456789012345678901234567890123456789")).toBe(false);
  expect(skips(head)).toBe(false);
});

test.each([
  ["refuses a preview", "preview", "preview:team:app|key", "main", ""],
  ["refuses a preview with the production key", "preview", "prod:app|key", "main", ""],
  ["refuses production with a preview key", "production", "preview:team:app|key", "main", ""],
  ["refuses production from another branch", "production", "prod:app|key", "feat/x", ""],
  ["refuses production with a test code", "production", "prod:app|key", "main", "TEST_OTP_CODE=1"],
  ["deploys production from main", "production", "prod:app|key", "main", "SITE_URL=https://app"],
])("the build %s", (name, VERCEL_ENV, CONVEX_DEPLOY_KEY, branch, stored) => {
  // Stands in for the Convex command line: lists the stored variables, and notes a deploy.
  const bunx = '#!/bin/sh\n[ "$*" = "convex env list" ] && echo "$STORED" || echo "$*" >deployed\n';
  const bin = join(repo, ".git/bin");
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, "bunx"), bunx, { mode: 0o755 });
  rmSync(join(repo, "deployed"), { force: true });
  const isRefused = name.startsWith("refuses");
  const vars = { VERCEL_ENV, CONVEX_DEPLOY_KEY, VERCEL_GIT_COMMIT_REF: branch, STORED: stored };
  const PATH = `${bin}:${process.env.PATH}`;
  expect(status("vercel-build.sh", { ...vars, PATH })).toBe(isRefused ? 1 : 0);
  expect(existsSync(join(repo, "deployed"))).toBe(!isRefused);
});
