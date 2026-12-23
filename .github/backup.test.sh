#!/usr/bin/env bash
# backup.sh against a throwaway repository: first copy, growth, no change, and a log that lost a game.
set -euo pipefail
script=$(realpath "$(dirname "$0")/backup.sh") dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
git init -q --bare "$dir/origin"
git clone -q "$dir/origin" "$dir/repo" 2>/dev/null
cd "$dir/repo"
git -c user.name=t -c user.email=t@t -c commit.gpgsign=false commit -q --allow-empty -m start
git push -q origin HEAD:refs/heads/main
run() { bash "$script" "file://$dir/log"; }
saved() { git -C "$dir/origin" show backup:games.jsonl; }
commits() { git -C "$dir/origin" rev-list --count backup; }

printf 'one\n' > "$dir/log"; run
[ "$(saved)" = one ] && [ "$(commits)" = 1 ]
printf 'one\ntwo\n' > "$dir/log"; run; run
[ "$(saved)" = $'one\ntwo' ] && [ "$(commits)" = 2 ]
for bad in 'one\n' 'one\nTWO\nthree\n' ''; do
  printf "$bad" > "$dir/log"
  if run; then echo "backed up a damaged log: $bad"; exit 1; fi
  [ "$(saved)" = $'one\ntwo' ]
done
echo ok
