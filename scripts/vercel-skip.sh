#!/usr/bin/env bash
# Vercel's ignoreCommand, in a file because vercel.json allows it only 256 characters. Exit 0 skips a production
# build: nothing that the app is built from changed since the last production deployment. Anything unsure builds.
set -u

last=${VERCEL_GIT_PREVIOUS_SHA:-}
[ "${VERCEL_ENV:-}" = production ] && [ -n "$last" ] || exit 1
# The same commit again is a redeploy, after a changed setting in Vercel.
[ "$last" != "$(git rev-parse HEAD)" ] || exit 1
# Also not 0 when the history doesn't reach back to that commit.
git diff --quiet "$last" HEAD -- ':/' ':/!*.md' ':/!docs' ':/!tests' ':/!*.test.ts' ':/!*.test.tsx' ':/!.agents' ':/!.claude' ':/!.github' || exit 1
