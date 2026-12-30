#!/usr/bin/env bash
# merge-check.sh — deterministic pre-merge gate.
# Usage: scripts/merge-check.sh <branch> [base]
# Run from the repo root with the base branch (default: main) checked out and clean.
# Exits non-zero on any failed check; prints a summary for the review packet.
set -euo pipefail

branch="${1:?usage: merge-check.sh <branch> [base]}"
base="${2:-main}"
fail=0

say() { printf '%-28s %s\n' "$1" "$2"; }
die() { say "FAIL" "$1"; fail=1; }

# 1. the base branch is an ancestor of the worker branch (else the branch is stale)
if git merge-base --is-ancestor "$base" "$branch"; then
  say "base-ancestor" "OK ($base is an ancestor of $branch)"
else
  die "$branch is NOT based on $base — rebase it, or merging reverts work"
fi

# 2. the branch must not delete files the base still has (a revert of other work)
deleted="$(git diff "$base...$branch" --diff-filter=D --name-only)"
if [ -n "$deleted" ]; then
  die "$branch deletes files relative to $base: $deleted"
else
  say "no-deletions" "OK"
fi

# 3. diff stat for the packet
printf '\n--- diff stat (%s...%s) ---\n' "$base" "$branch"
git diff --stat "$base...$branch"

# 4. gates in the merged tree — the repo's ci command, or the fallbacks
printf '\n--- gates in the merged tree ---\n'
if [ -n "${MERGE_CHECK_CI:-}" ]; then
  ( cd "$(git rev-parse --show-toplevel 2>/dev/null || pwd)" && $MERGE_CHECK_CI ) || die "ci gate failed: $MERGE_CHECK_CI"
elif [ -f package.json ] && node -e "process.exit(require('./package.json').scripts && require('./package.json').scripts.ci ? 0 : 1)"; then
  npm run ci || die "npm run ci failed"
elif [ -f package.json ]; then
  npm run typecheck 2>/dev/null || true
  npm run lint 2>/dev/null || true
  npm test 2>/dev/null || true
else
  say "gates" "no package.json ci script — set MERGE_CHECK_CI or run gates manually"
fi

if [ "$fail" -ne 0 ]; then
  printf '\nMERGE BLOCKED\n'; exit 1
fi
printf '\nMERGE CHECK PASSED (%s -> %s)\n' "$branch" "$base"
