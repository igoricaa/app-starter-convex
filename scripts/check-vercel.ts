// `bun run check:vercel`: Vercel itself refuses a bad vercel.json only after the merge, when it deploys production.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";

const list = execFileSync("git", ["ls-files", ":(top,glob)**/vercel.json"], { encoding: "utf8" });
const files = list.split("\n").filter(Boolean);
const problems = files.length > 0 ? [] : ["No vercel.json found."];
for (const file of files) {
  const { ignoreCommand = "", git } = JSON.parse(readFileSync(file, "utf8")) as {
    ignoreCommand?: string;
    git?: { deploymentEnabled?: unknown };
  };
  if (ignoreCommand.length > 256) problems.push(`${file}: ignoreCommand is over 256 characters.`);
  const script = /^bash (\S+\.sh)\b/.exec(ignoreCommand)?.[1];
  if (!script || !existsSync(join(dirname(file), script))) {
    problems.push(`${file}: ignoreCommand must be "bash <script>", with a script that exists.`);
  }
  if (!isDeepStrictEqual(git?.deploymentEnabled, { "**": false, main: true })) {
    problems.push(`${file}: git.deploymentEnabled must be {"**": false, "main": true}.`);
  }
}
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
