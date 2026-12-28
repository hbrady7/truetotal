#!/usr/bin/env bash
# Vercel "Ignored Build Step". Exit 0 skips the deployment, exit 1 builds it.
# We skip builds when a push only touches docs, CI config or eval reports,
# which keeps us well inside the Hobby plan's 100 deployments a day.

previous="${VERCEL_GIT_PREVIOUS_SHA:-}"
if [ -z "$previous" ] || ! git cat-file -e "${previous}^{commit}" 2>/dev/null; then
  previous="HEAD^"
fi
if ! git cat-file -e "${previous}^{commit}" 2>/dev/null; then
  echo "No earlier commit to compare with. Building."
  exit 1
fi

if git diff --quiet "$previous" HEAD -- . \
  ':(exclude)docs' \
  ':(exclude)README.md' \
  ':(exclude)CLAUDE.md' \
  ':(exclude)AGENTS.md' \
  ':(exclude).github' \
  ':(exclude)evals/reports'; then
  echo "Only docs, CI or reports changed. Skipping this build."
  exit 0
fi

echo "Site files changed. Building."
exit 1
