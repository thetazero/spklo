#!/usr/bin/env bash
# real-log.sh IMAGE: start it as box does, on the newest backup of the real log. It must read every line and rate every game.
set -euo pipefail
dir=$(mktemp -d)
git fetch -q --depth 1 origin backup || { echo "::error::could not fetch the backup branch"; exit 1; }
git show FETCH_HEAD:games.jsonl > "$dir/games.jsonl"
echo '{"id":855,"at":"2026-12-24T18:00:00Z","type":"tournament","name":"a kind this version does not know"}' >> "$dir/games.jsonl"
[ -s "$dir/games.jsonl" ] || { echo "::error::the backup of the log is empty"; exit 1; }
events=$(wc -l < "$dir/games.jsonl")
games=$(jq -s '(map(select(.type == "game")) | length) - (map(select(.type == "remove")) | length)' "$dir/games.jsonl")

sudo chown -R 1000:1000 "$dir"
docker rm -f real >/dev/null 2>&1 || true
trap 'docker logs real; docker rm -f real >/dev/null' EXIT
docker run -d --name real -p 8081:8080 --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges \
  --memory 32m --memory-swap 32m -v "$dir:/data" "$1" >/dev/null
answer=$(curl -fsS --retry 20 --retry-delay 1 --retry-all-errors -m 60 localhost:8081/api/history) || { echo "::error::it does not start on the real log"; exit 1; }
got=$(jq -r '"\(.table.version) events, \(.table.games | length) games, \(.table.elos | length) rated, failed: \(.failed)"' <<< "$answer")
want="$events events, $games games, $games rated, failed: null"
[ "$got" = "$want" ] || { echo "::error::the real log has $want. It gave $got"; exit 1; }
echo "the real log: $got"
