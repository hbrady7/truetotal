#!/usr/bin/env bash
# Keeps one GitHub issue per scheduled job, so the owner gets an email when something needs them.
#   issue.sh open  <label> <title> <body-file>  comments on the open issue with this label, or opens one
#   issue.sh close <label> <comment>            closes the open issue with this label, if there is one
# Needs GH_TOKEN (the workflow's token with issues: write).
set -euo pipefail
action=$1
label=$2
gh label create "$label" --color BFD4F2 --description "Opened by a scheduled job (docs/RUNBOOK.md)" --force > /dev/null
existing=$(gh issue list --label "$label" --state open --limit 1 --json number --jq '.[0].number // empty')
run="${GITHUB_SERVER_URL:-https://github.com}/${GITHUB_REPOSITORY:-}/actions/runs/${GITHUB_RUN_ID:-}"
case "$action" in
  open)
    body=$(cat "$4"; printf '\n\nRun: %s\n' "$run")
    if [ -n "$existing" ]; then
      gh issue comment "$existing" --body "$body"
    else
      gh issue create --title "$3" --label "$label" --body "$body"
    fi
    ;;
  close)
    if [ -n "$existing" ]; then gh issue close "$existing" --comment "$3 ($run)"; fi
    ;;
  *)
    echo "usage: issue.sh open|close <label> ..." >&2
    exit 2
    ;;
esac
