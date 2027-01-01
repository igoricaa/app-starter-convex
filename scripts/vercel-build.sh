#!/usr/bin/env bash
# Vercel's build command, and the only way to production. Convex picks the target deployment from
# CONVEX_DEPLOY_KEY. Only main builds on Vercel (vercel.json), so refuse everything else before touching anything.
set -euo pipefail

case "${VERCEL_ENV:-}:${CONVEX_DEPLOY_KEY:-}" in
  production:prod:*) ;;
  *)
    echo "Refusing to build: only production builds, with a production CONVEX_DEPLOY_KEY. VERCEL_ENV is '${VERCEL_ENV:-}'." >&2
    exit 1
    ;;
esac
# A new Vercel project's first Git deployment goes to production, whatever its branch.
if [ "${VERCEL_GIT_COMMIT_REF:-}" != main ]; then
  echo "Refusing to deploy: production builds only from main, not '${VERCEL_GIT_COMMIT_REF:-}'." >&2
  exit 1
fi
vars=$(bunx convex env list) || { echo "Could not read the production env vars." >&2; exit 1; }
if grep -q '^TEST_OTP_CODE=' <<<"$vars"; then
  echo "Refusing to deploy: TEST_OTP_CODE is set on the production deployment." >&2
  exit 1
fi
bunx convex deploy --cmd 'bun run build'
