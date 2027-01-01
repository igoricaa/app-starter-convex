# app-starter-convex

app-kit's starter for Convex apps: TanStack Start on Vercel, Convex, Better Auth with email codes, and shadcn/ui on Base UI.

New apps are created from this template with `/app-setup new <name>`, the user-level skill in [igoricaa/app-kit](https://github.com/igoricaa/app-kit). It also wires the app's services.

## Inside

- The account page as the reference slice: `convex/account.ts`, its tests, and `src/routes/_authed/account.tsx`.
- Sign-in with email codes, a seeded test account, and one Playwright test of the flow.
- `bun run walk:local` and `bun run e2e`: the built app on your computer with a throwaway Convex backend, to look at or to run the sign-in test on. Sign in as `test@example.test` with `TEST_OTP_CODE` from `.env.e2e`.
- CI: `verify` on every PR and on `main`; `e2e` on every PR, on a local copy inside the job. Neither needs a GitHub secret. The repository variable `CI_RUNNER` picks another machine.
- `scripts/vercel-build.sh`, the only path to production: merging to `main`. Pull requests get no preview, and a merge with only documents, tests or workflows skips the build (`scripts/vercel-skip.sh`).
- The kit's agent files: `AGENTS.md`, the skills in `.agents/skills/` and `docs/agents/`.

## Links

- [`AGENTS.md`](AGENTS.md): how to work here. Read it first.
- [`docs/internals/convex.md`](docs/internals/convex.md): Convex rules.
- Live: https://app-starter-convex.vercel.app
