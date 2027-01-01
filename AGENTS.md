# App Starter (Convex)

The app-kit starter for Convex apps: TanStack Start on Vercel, Convex, and Better Auth with email codes. Shape replaces this paragraph with what the app is, who uses it, and what makes it special.

## A note from Igor

I like simple systems and software that feels obvious. Don't preserve complexity because it already exists, and don't add machinery because it looks impressive. Understand the real constraint, then build the smallest thing that makes the correct behaviour unsurprising.

Measure twice, cut once, and YAGNI. Fight scope creep.

Treat this file as good defaults, not hard rules. If a rule fights the task in front of you, say so and ask before breaking it.

## The ways to hurt yourself

1. **Touching production.**
   - Never run `convex deploy`, anything with `--prod`, or `convex import` (`--replace` wipes tables).
   - Production changes only by merging to `main`; Vercel's build deploys it (`scripts/vercel-build.sh`).
   - Never read, print or copy a deploy key.
2. **Printing secrets.** Never echo, log or commit one. Generate a secret and pipe it straight in: `openssl rand -base64 32 | bunx convex env set BETTER_AUTH_SECRET`.
3. **Breaking open tabs.** Users keep the old frontend open after a deploy, so a public function's arguments and return value change only additively. Removals and renames go in a later PR.
4. **Narrowing data in one step.** It takes three PRs: widen the schema, migrate (`@convex-dev/migrations`), then narrow, and only after the migration has completed. Igor takes a backup first. No copy of real data tries it out before the merge, so a migration that moves existing data gets a test with rows in the old shape, and the old code and the new code must both work with what it leaves.
5. **Running `convex dev`.** There is one dev deployment, and only Igor runs it. Builders run `bunx convex codegen` and test with `convex-test`; the browser walk uses `bun run walk:local`, which has its own backend.

## Hit every surface

The most common defect is a change that works on the path you tested and is missing everywhere else. Before calling work done, walk this list and say which entries applied:

- **Entry points:** every route, nav item and link that reaches the feature.
- **Roles and tenants:** who may see or do it, and what everyone else sees.
- **Reverse states:** a way in needs a way out and a way to see it.
- **Loading, empty and error states,** at 1440 and 390.
- **Email:** any message the change sends or should send.
- **Seed data:** a new kind of record needs seed rows, so the local copy shows it.
- **Docs:** whether the change makes existing guidance wrong.

## Dev servers

- `bun install`. New worktrees get `.env.local` and dependencies from `t3.json` / `.worktreeinclude`.
- `bun run dev` runs Vite and `convex dev` together on port 3000. Only Igor runs it. It deletes and regenerates `src/routeTree.gen.ts` first, to work around a nitro beta restart bug (see `docs/internals/convex.md`).
- Agents run `bun run walk:local`: the built app on a free port, with a throwaway Convex backend and the seed (`scripts/local.ts`). It reads no `.env.local` and takes no key from the shell, so it can't reach dev or production. Ctrl-C, or SIGINT to its PID, stops all of it.
- Stop what you started, by the PID you captured. Never kill by name or pattern.

## Test data

- `bunx convex run seed` creates the seeded accounts (see `convex/seed.ts`). It refuses wherever `TEST_OTP_CODE` is unset, which includes production.
- Sign in as a seeded account with the code in `TEST_OTP_CODE`. It works only outside production, and only for seeded addresses. `walk:local` and `bun run e2e` make a new code each time, and nobody has to print it.

## Verifying

- **Smallest proof:** format the files you touched with `bunx oxfmt <files>`; run the tests that cover the change, plus `bunx oxlint --type-aware <files>` and `bunx tsc --noEmit`. CI runs the full suite.
- **Backend changes** ship with focused `convex-test` tests at the function boundary: who may call it, whose data it touches, and the error codes. Copy `convex/account.test.ts`.
- **Test meaningful behaviour.** No static-render tests, no tests that mirror the implementation, no snapshots.
- **End-to-end:** one Playwright test (sign-in). `bun run e2e` starts its own local copy and runs the test on it; CI does the same. Add one only for a flow whose breaking would really hurt.
- **Browsers:** the browser walk runs on `bun run walk:local` through `e2e mcp` (see [docs/agents/build.md](docs/agents/build.md) and `.agents/skills/e2e`). Each session opens with `tests/open.e2e.ts`, and the walk types the code as the `sign-in-code` secret. Sign-ins as the seeded account must not overlap, so sessions sign in one at a time.

## Pull requests

- Conventional commit titles in plain language, with the Linear key: `feat(account): edit display name (APP-12)`.
- The body follows [docs/agents/build.md](docs/agents/build.md).
- **Every PR runs `/review`** ([review skill](.agents/skills/review/SKILL.md)). Every later commit except a clean merge of `main` gets a re-look.
- **You merge your own PRs.** Do not ask. Once every reviewer has answered, nothing is open on the latest commit, the walk passed (UI) and CI is green, merge as [docs/agents/build.md](docs/agents/build.md) says. Merging deploys production.
- **Igor's word first**, for that exact PR, when it:
  - moves, rewrites or deletes stored data (he takes the backup);
  - changes what people pay, or how billing or sign-in works, or spends money;
  - changes who can see or do something, unless the ticket he approved states that rule and a test proves it;
  - shows users something new for the first time (not code that ships switched off, not a design he picked);
  - sends people outside something it does not send today;
  - weakens a safety gate, a rule in this file or the only test of a rule;
  - can't be undone within an hour, or he asked to see it first.
- For those, ask once per batch, naming each PR, with your pick. Take other work meanwhile.

## Documentation

Most changes need no doc change. Agents can read the code.
- **`docs/internals/`** is for constraints that span files and traps that are hard to see in the source. Before adding a paragraph, ask what a maintainer would get wrong without it.
- **Rewrite or delete** text that a change makes untrue. Never append a second account.
- **`GLOSSARY.md`** holds terms only.
- **`docs/adr/`** is for decisions that are hard to reverse, surprising, and a real trade-off.
- **`docs/decisions.md`** holds product rules in force, one line each, added only on Igor's yes.

## Plans and work artifacts

- Never commit plans, research notes, reports, handovers or scratch files.
- Specs and tickets live in Linear (`docs/agents/issue-tracker.md`). A merged PR is the implementation record.
- Research is saved only when Igor says so.

## How it works

- **Data:** the browser talks to Convex through TanStack Query (`@convex-dev/react-query`). Routes load data on the server with `ensureQueryData`, then stay live over the Convex socket.
- **Auth:** Better Auth runs inside Convex as a component, and Start proxies `/api/auth/*` to it.
  - The root route reads the session token on the server, so signed-in pages render with data.
  - `_authed` redirects signed-out visitors on the server.
- **Deploys:** only `main` builds on Vercel (`git.deploymentEnabled`), with `scripts/vercel-build.sh`. Pull requests get no preview: in our other apps previews were most of the builds, and builds nearly the whole bill. A merge that changes only documents, tests or workflows builds nothing (`scripts/vercel-skip.sh`).
  - The build refuses everything that is not production, a deploy key that is not production's, any branch but `main`, and a backend with `TEST_OTP_CODE` set.
  - `convex deploy` builds the web app against the production backend, then pushes the functions.

## Where code lives

- `convex/`: the backend.
  - Read `convex/_generated/ai/guidelines.md` and `docs/internals/convex.md` before writing Convex code.
  - `convex/functions.ts` holds the only query, mutation and action builders.
- **The reference slice:** `convex/account.ts`, `convex/account.test.ts` and `src/routes/_authed/account.tsx`. Copy its shape for new features.
- `src/routes/`: pages (file routes); `_authed/` needs a session.
- `src/components/ui/`: shadcn components (Base UI). They own their look.
- `src/lib/`: the auth client and server helpers.
- `tests/e2e/`: the one Playwright test.

## Taste

- **Every public function** goes through `convex/functions.ts`, validates its arguments, returns a narrow object, and throws `appError(code, message)`.
- **Identity** comes from `ctx.user`, never from arguments.
- **Ownership and tenancy** are checked against the record: load it and check its owner inside the mutation.
- **External services:** use a Convex component first. Otherwise write an Effect service, called from a thin action that writes back through a mutation. No Effect inside queries and mutations.
- **Validation** uses Convex `v.*` validators in functions and Effect Schema elsewhere. No Zod unless a dependency forces it.
- **UI components own their look.** Pick a `variant` or `size`; never restyle one with `className`. Layout goes on a wrapping element. `@shadcn/lint` enforces it. See `docs/internals/web-ui.md` once the UI foundation writes it.
- Inferred types over annotations. `any` is the enemy.
- **Comments** describe how a thing is used, mostly on functions. Never narrate lines. A lint or type suppression carries its reason.

<!-- app-kit:start (kit-owned; refresh replaces this block) -->

## Agents, sessions and routing

The same in every repo. Igor works only in T3 Code. This section wins over any skill.

### Sessions

Once work has Igor's go, start every next step that needs nothing from him yourself. If the Skill tool refuses a typed-only skill the work needs, read its `SKILL.md` and follow it.

- **Shape** (one session): `/grill-with-docs` (ADR only if hard to reverse, surprising and a real trade-off) → one screen Igor approves (approach, spec outline, risks, test seams, `Design:` Paper first or code) → `/to-spec` → spec challenge (blockers only, smallest fix) → `/to-tickets`, with `/design` before it when Paper comes first. The approved screen answers those skills' own questions; ask only what it leaves open. Commit the glossary, decisions and ADRs straight to `main`, then launch `/build` in a fresh thread. Igor can stop at any step.
- **Build:** `/build`, a fresh thread per batch. A small, clear feature (one piece, no new data model, not High-Stakes) skips Shape: `/build <what>` writes one ticket (acceptance criteria, test seam) and builds it.
- **Tiny tweaks** (copy, spacing, a label; nothing High-Stakes): straight to `main`, no PR, no review.

### Routing

- **Models, effort, accounts and reviewers:** Igor's rules file, "Who does what", loaded in every session. One addition: Sonnet 5.6 `medium` builds screens and views that aren't High-Stakes.
- **Review tiers** (High-Stakes or Standard) and procedure: [review skill](.agents/skills/review/SKILL.md). High-Stakes work gets its own PR.
- **Limits:** at most 10 Opus agents (6 at `high`) and 20 Codex agents at once. Never fan out per item. If T3 is unreachable, stop and say so; never swap a model silently.
- **Read-only:** reviews, challenges and batched checks, whichever model runs them. Sol 6.2 writes code only when Igor asks. Gemini 4 Neon writes only the report file a `/research` brief names, and word-for-word copies in the tracker.
- **T3 tasks:** each retry gets a new `clientRequestId`. Only `status: completed` + `workState: result_available` is a result. To replace a task, `task_cancel` it and wait for it to stop. Omit `runtimeMode` on `delegate_task`; `approval-required` is not read-only, it waits for Igor's click per command.
- **Web reads:** a refusal can look like a 404. Then use hosted Firecrawl, also for clicks and logins.
- **Blockers:** don't stall. A choice that can be undone: make it and log it in the ticket or PR. Shared databases, migrations, merges that need his word, manual deploys, spend and irreversible steps stay Igor's.
- **Bugs:** reproduce first, with `diagnosing-bugs`.

<!-- app-kit:end -->

## Agent skills

### Issue tracker

Linear (MCP `<server>`), team `TEAM_KEY`, project `PROJECT_NAME`. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context. See `docs/agents/domain.md`.
