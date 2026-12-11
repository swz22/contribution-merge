#!/usr/bin/env bash
# Copies the last published card files into $OUT so the CLI can compare against them.
# A missing branch (first run) is fine.
set -euo pipefail
: "${OUT:?}" "${BRANCH:?}" "${TOKEN:?}" "${GITHUB_SERVER_URL:?}" "${GITHUB_REPOSITORY:?}"

mkdir -p "$OUT"
cd "$OUT"
git init -q
auth="AUTHORIZATION: basic $(printf 'x-access-token:%s' "$TOKEN" | base64 | tr -d '\n')"
if git -c http.extraheader="$auth" fetch -q --depth=1 "$GITHUB_SERVER_URL/$GITHUB_REPOSITORY.git" "$BRANCH" 2>/dev/null; then
  git checkout -q FETCH_HEAD -- .
  echo "Loaded the previous card from the '$BRANCH' branch."
else
  echo "No '$BRANCH' branch yet; this is the first run."
fi
rm -rf .git
