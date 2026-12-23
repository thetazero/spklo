#!/usr/bin/env bash
# backup.sh URL: commit the log at URL to origin's `backup` branch, if it only grew.
set -euo pipefail
new=$(mktemp) work=$(mktemp -d)
curl -fsS --retry 3 --retry-delay 5 "$1" -o "$new"
[ -s "$new" ] || { echo "::error::the log is empty"; exit 1; }

# 2 is "no such branch". Any other failure is not knowing, and must not start afresh.
code=0; git ls-remote --exit-code origin refs/heads/backup >/dev/null || code=$?
if [ "$code" = 0 ]; then
  git fetch -q origin backup
  git worktree add -q --detach "$work" FETCH_HEAD
  old=$work/games.jsonl
  if ! cmp -s "$old" <(head -c "$(stat -c %s "$old")" "$new"); then
    echo "::error::the log no longer begins with the last backup: games were lost or rewritten. The backup is unchanged."
    exit 1
  fi
  cp "$new" "$old"
  cd "$work"
elif [ "$code" = 2 ]; then
  cd "$work"
  git init -q
  git remote add origin "$(git -C "$OLDPWD" remote get-url origin)"
  # The checkout's sign-in, which actions/checkout keeps in its config.
  git -C "$OLDPWD" config --get-regexp '^(http|includeif)\.' | while read -r key value; do git config "$key" "$value"; done || true
  cp "$new" games.jsonl
else
  echo "::error::could not ask for the backup branch"; exit 1
fi

git add games.jsonl
if git diff --cached --quiet; then echo "nothing new"; exit 0; fi
git -c user.name=backup -c user.email=backup@users.noreply.github.com -c commit.gpgsign=false commit -qm "$(wc -l < games.jsonl) events"
git push -q origin HEAD:refs/heads/backup
echo "backed up $(wc -l < games.jsonl) events"
