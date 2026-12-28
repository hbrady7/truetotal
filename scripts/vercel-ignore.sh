#!/usr/bin/env bash
# Vercel "Ignored Build Step". Exit 0 skips the deployment, exit 1 builds it.
# We skip builds when a push only touches docs, CI config or eval reports,
# which keeps us well inside the Hobby plan's 100 deployments a day.

previous="${VERCEL_GIT_PREVIOUS_SHA:-}"
if [ -z "$previous" ]; then
  echo "No earlier deployment on this branch. Building."
  exit 1
fi
if ! git cat-file -e "${previous}^{commit}" 2>/dev/null; then
  echo "Earlier deployed commit is not in this clone. Building."
  exit 1
fi

if git diff --quiet "$previous" HEAD -- . \
  ':(exclude)docs' \
  ':(exclude)README.md' \
  ':(exclude)CLAUDE.md' \
  ':(exclude)AGENTS.md' \
  ':(exclude).github' \
  ':(exclude)evals/reports'; then
  echo "Only docs, CI or reports changed since the last deployment. Skipping this build."
  exit 0
fi

echo "Site files changed. Building."
exit 1
