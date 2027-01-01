# This app's facts for /build and /review

The two skills are the same in every repo. What is only true here is in this file.

## Build

- **Worktree:** `git worktree add ../<app>-wt/<slug> -b <feat|fix|chore>/<slug> origin/main`, then the setup command from `t3.json` in it.
- **Design doc:** `docs/internals/web-ui.md`. The UI foundation (`/design`) writes it, before any screen.
- **PR body** has no template: the problem and the fix; before/after screenshots when the look changed; the door line ("Two-way door: a flag flip reverts it", or "One-way door: drops column X"); the Linear links; `Surfaces:`; who built it; the Review line.

## Walk

- **Where:** on `bun run walk:local` in the PR's worktree, started in the background. It prints `Ready` with its address when it is up, and writes the ignored `.env.e2e`. It shows the code as it was at the start, so start it again after a change.
- **What is off there:** emails and every other outside service. What only the real one can show is looked at in production after the merge.
- **Walker:** runs in that worktree, one session at a time: `open_session { config: "<worktree>/e2e.config.ts", target, test: "tests/open.e2e.ts" }`. It signs in by typing the `sign-in-code` secret by name, takes no screenshot until it is signed in (screenshots mask only password fields), uses the app's own theme switch, restores data it changed, and closes every session.
- **What it checks:** `docs/design.md` → The review pass, on the changed screens. For the UI foundation, navigation, shared components, new interaction patterns, auth, money and permissions: every state, both themes, long content and focus.
- Each worktree has its own copy, backend and `.env.e2e`, so walks in different worktrees run side by side; one worktree has one walk at a time. Stop yours when it ends (SIGINT to its PID); that also deletes `.env.e2e`.
- **A client who wants to see it** gets screenshots or a recording first: there is no link before the merge. A temporary staging setup is Igor's decision.
- Codex loads the `e2e` tools only in a folder it trusts (`/app-setup` does that).

## Merge

From the main checkout, one PR at a time:

1. The PR's head must be the commit the Review line names, or that plus clean merges of `main`. Then `gh pr update-branch <n>`, `git pull --ff-only` in the worktree, and `gh pr ready <n>`.
2. `gh pr checks <n> --watch`, then `gh pr checks <n> --json name,bucket --jq '.[] | select(.name == "verify" or .name == "e2e") | .bucket'` must print `pass` twice. `skipping` is the draft's old result. There is no Vercel build to wait for. A real failure: `gh pr ready <n> --undo`.
3. If `main` moved, start again at 1. Otherwise, at once: `gh pr merge <n> --squash --delete-branch --match-head-commit <that head> --subject "<PR title> (#<n>)" --body "Co-Authored-By: <builder model attribution>"`.
4. Confirm shipped: the merge SHA's deployment is Ready (or skipped, because nothing that the app is built from changed, see `scripts/vercel-skip.sh`), and `/sign-in` and `/api/auth/ok` return 200.

- **A migration that moves existing data:** nothing tries it on real rows before the merge. The PR has a test with rows in the old shape, and proves that the old code and the new code both work with the result: open tabs keep the old code, and a build that fails on Vercel leaves it live. Igor takes the backup first.
- **A deploy that fails** shows after the merge, and the old pages stay live. Fix it at once. If the log shows that Convex already got the new functions, a revert is not enough: its files equal the last good deployment, so `scripts/vercel-skip.sh` skips it and the new functions stay. Then also press Redeploy on the last good deployment in Vercel, which always builds.

CI that never started because of GitHub billing: run what the required checks run on that exact commit (`bun run check` and `bun run e2e`), put the results in the PR, and merge if all pass. Any other red CI blocks.

## High-Stakes, besides the review skill's list

- a public function's arguments or return value that change other than by adding.

Only Igor dismisses a Critical or High finding on a High-Stakes PR that names its concrete failing case, or the rule left without its only test (his rule, 23 December).

## Invariants

- Every public function checks who is asking, and the tenant through the record itself. Another user's record answers like a missing one.
- Server-only code is never reachable from a client. Every argument is validated. Returns are narrow.

## Users

Signed out, and every role the app has.
