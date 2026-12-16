#!/usr/bin/env bash
# Force-pushes the card files as a single commit to $BRANCH. Old versions aren't kept:
# the card is regenerated daily, so its history has no value and would only grow the repo.
set -euo pipefail
: "${OUT:?}" "${BRANCH:?}" "${TOKEN:?}" "${GITHUB_SERVER_URL:?}" "${GITHUB_REPOSITORY:?}"

cd "$OUT"
rm -rf .git
git init -q -b "$BRANCH"
git add contributions-light.svg contributions-dark.svg contributions.json index.html .nojekyll
git -c user.name="github-actions[bot]" -c user.email="41898282+github-actions[bot]@users.noreply.github.com" \
  commit -q -m "chore: update contribution card"
auth="AUTHORIZATION: basic $(printf 'x-access-token:%s' "$TOKEN" | base64 | tr -d '\n')"
git -c http.extraheader="$auth" push -q -f "$GITHUB_SERVER_URL/$GITHUB_REPOSITORY.git" "HEAD:refs/heads/$BRANCH"
echo "Published to the '$BRANCH' branch."
