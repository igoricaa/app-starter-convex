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
4. **Narrowing data in one step.** It takes three PRs: widen the schema, migrate (`@convex-dev/migrations`), then narrow, and only after the migration has completed. Igor takes a backup first.
5. **Running `convex dev`.** There is one dev deployment, and only Igor runs it. Builders run `bunx convex codegen` and test with `convex-test`; `/build`'s browser walk uses the PR's preview, which has its own backend.

## Hit every surface

The most common defect is a change that works on the path you tested and is missing everywhere else. Before calling work done, walk this list and say which entries applied:

- **Entry points:** every route, nav item and link that reaches the feature.
- **Roles and tenants:** who may see or do it, and what everyone else sees.
- **Reverse states:** a way in needs a way out and a way to see it.
- **Loading, empty and error states,** at 1440 and 390.
- **Email:** any message the change sends or should send.
- **Seed data:** a new kind of record needs seed rows, so previews show it.
- **Docs:** whether the change makes existing guidance wrong.

## Dev servers

- `bun install`. New worktrees get `.env.local` and dependencies from `t3.json` / `.worktreeinclude`.
- `bun run dev` runs Vite and `convex dev` together on port 3000. Only Igor runs it. It deletes and regenerates `src/routeTree.gen.ts` first, to work around a nitro beta restart bug (see `docs/internals/convex.md`).
- Stop what you started, by the PID you captured. Never kill by name or pattern.

## Test data

- `bunx convex run seed` creates the seeded accounts (see `convex/seed.ts`). It refuses wherever `TEST_OTP_CODE` is unset, which includes production.
- Sign in as a seeded account with the code in `TEST_OTP_CODE`. It works only in dev and previews, and only for seeded addresses. Previews get dev's code, so one value works on both. Use it without printing it: `TEST_OTP_CODE="$(bunx convex env get TEST_OTP_CODE)" bunx playwright …`.
- Each branch's previews share one backend, seeded when it's created.

## Verifying

- **Smallest proof:** format the files you touched with `bunx oxfmt <files>`; run the tests that cover the change, plus `bunx oxlint --type-aware <files>` and `bunx tsc --noEmit`. CI runs the full suite.
- **Backend changes** ship with focused `convex-test` tests at the function boundary: who may call it, whose data it touches, and the error codes. Copy `convex/account.test.ts`.
- **Test meaningful behaviour.** No static-render tests, no tests that mirror the implementation, no snapshots.
- **End-to-end:** one Playwright test (sign-in). Add one only for a flow whose breaking would really hurt.
- **Browsers:** the browser walk runs on the preview through `e2e mcp` (see `/build` and `.agents/skills/e2e`). `bash scripts/e2e-env.sh <url>` writes the ignored `.env.e2e` it reads. Each session opens with `tests/open.e2e.ts`, which gets past Vercel protection; the walk types the code as the `sign-in-code` secret. Sign-ins as the seeded account must not overlap, so sessions sign in one at a time.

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
- **Deploys:** Vercel runs `scripts/vercel-build.sh` on every deploy.
  - It refuses a deploy key from the wrong environment, a production build from any branch but `main`, and a production backend with `TEST_OTP_CODE` set.
  - `convex deploy` builds the web app against the target backend, then pushes the functions.
  - A preview creates its branch's backend and seeds it, or reuses it on later pushes. Production deploys to the production backend.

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

Igor works only in T3 Code. This section owns models and wins over any skill. Never keep binding cross-model rules in Claude-only memory.

### Sessions

Igor starts every session, except under `/factory`; each ends by naming the next command.

- **Shape** (one session): `/grill-with-docs` (ADR only if hard to reverse, surprising and a real trade-off) → one screen Igor approves (approach, spec outline, risks, test seams, `Design:` Paper first or code) → `/to-spec` into a Linear parent → spec challenge → `/to-tickets`, or `/design` when Paper comes first. Commit the glossary, decisions and ADRs straight to `main` before `/build`.
- **Build:** `/build`, a fresh session per batch. A small, clear feature (one piece, no new data model, not High-Stakes) skips Shape: `/build <what>` writes one ticket (acceptance criteria, test seam) and builds it.
- **Tiny tweaks** (copy, spacing, a label): straight to `main`, no PR, no review.

### Routing

Every dispatch pins model and effort. `high` is the top effort; only the spec or plan challenge runs at `xhigh`. At most 10 Opus agents (6 at `high`) and 20 Codex agents at once. If T3 is unreachable, stop and say so; never swap a model silently.

| Work | Model | Effort |
| --- | --- | --- |
| Discovery and spec | Igor's pick: Opus 5.6 or Astra 6.3 | `high` |
| Spec or plan challenge (blockers only, smallest fix) | The other one: Astra 6.3 when Opus wrote it, Opus 5.6 when Astra wrote it. A small feature that skips Shape has no spec to challenge | `xhigh` |
| `/build` coordinator | Igor's pick, per thread | `high` |
| Backend or mixed builder (mostly screens: screens builder) | Opus 5.6 | `medium`; `high` on High-Stakes |
| Design session, UI foundation | Opus 5.6 | `high` |
| Screens and views | Sonnet 5.6 | `medium` |
| **Review, bigger or High-Stakes PR:** once, on the finished PR; on High-Stakes also every re-look and later commit | Opus 5.6 + Astra 6.3, in fresh sessions | `high` |
| **Review, small PR** (one piece, no new data model, not High-Stakes), and every other re-look or later commit | Opus 5.6 + Gemini 4 Neon, in fresh sessions | `high` |
| UI browser walk (`e2e mcp`), computer use | Sol 6.2 | `medium` |
| Research (`.agents/skills/research`) | Gemini 4 Neon; Sol 6.2 `medium` if it is unreachable or its web search fails | `high` |
| Hard debugging | Astra 6.3 (`/diagnosing-bugs`), then Opus 5.6 to fix | `high` |
| Repo questions | native read-only helper (Opus 5.6) | `medium` |

- **Review tiers** (High-Stakes or Standard) and procedure: [review skill](.agents/skills/review/SKILL.md). High-Stakes work gets its own PR.
- **Delegates:** Sol 6.2 runs only via T3 `delegate_task` (`serviceTier: "default"`) and writes code only when Igor asks. Reviews, challenges and batched checks are read-only, whichever model runs them. Astra 6.3 runs via `delegate_task` (`reasoningEffort`). Gemini 4 Neon runs via `delegate_task` (`antigravity_gemini`, `thought_level: "high"`) for reviews, research and batched checks. Never fan out per item. If Neon is unreachable for a batched check, note it in the PR or Linear issue and continue. Its only writes are word-for-word Linear copying under [issue-tracker.md](docs/agents/issue-tracker.md#access) and the report file a `/research` brief names. Fable 5.2 joins only when Igor names it. Astra 6.3 joins for the roles named in this section and the Linear exceptions, or when Igor names it.
- **T3 tasks:** each retry gets a new `clientRequestId`. Only `status: completed` + `workState: result_available` is a result. To replace a task, `task_cancel` it and wait for it to stop. Omit `runtimeMode` on `delegate_task`; `approval-required` is not read-only, it waits for Igor's click per command.
- **Web reads:** `firecrawl-local` MCP (`firecrawl_local` in Codex) for known URLs; refusals can look like 404s. Hosted Firecrawl for search, clicks, logins and refusals.
- **Blockers:** don't stall: pick the best option, have Astra 6.3 `high` challenge it, record it in Linear, continue. Shared databases, migrations, merges that need his word, manual deploys, spend and irreversible steps stay Igor's.
- **Skills:** reproduce bugs first with `diagnosing-bugs`. If the Skill tool cannot run a skill, ask Igor to invoke it; under `/factory`, read its `SKILL.md` and follow it.

<!-- app-kit:end -->

## Agent skills

### Issue tracker

Linear (MCP `<server>`), team `TEAM_KEY`, project `PROJECT_NAME`. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context. See `docs/agents/domain.md`.
