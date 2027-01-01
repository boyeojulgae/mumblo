#!/usr/bin/env bash
# Deletes what the E2E tests posted from the two test accounts and undoes follows between them.
# SINCE: delete posts created at or after this ISO time (default: the last 3 days, so leftovers
# from an earlier run that hit the server's rate limit are cleaned up too).
# The server allows only so many deletes in a short time (HTTP 429); those posts are left for the
# next run instead of failing the job. They are "mentioned only" posts between the test accounts.
set -u
: "${TEST_DOMAIN:?}" "${T1:?}" "${T2:?}"
ids_of=()
# (BSD date on the macOS runners, GNU date on Linux)
SINCE="${SINCE:-$(date -u -v-3d +%Y-%m-%dT%H:%M:%SZ 2>/dev/null || date -u -d '3 days ago' +%Y-%m-%dT%H:%M:%SZ)}"
case "$SINCE" in 20*) ;; *) echo "could not work out the date; not deleting anything"; exit 0 ;; esac
left=0
for T in "$T1" "$T2"; do
  me=$(curl -fsS -H "Authorization: Bearer $T" "https://$TEST_DOMAIN/api/v1/accounts/verify_credentials") || { echo "::warning::could not reach a test account (the server may be rate limiting); posts left for next time"; left=$((left + 1)); continue; }
  id=$(jq -r .id <<<"$me")
  ids_of+=("$id")
  # "Mentioned only" posts don't appear in an account's post list, so also read its home timeline
  # (where its own direct posts and replies show up) and keep only posts written by this account
  ids=$( {
    curl -fsS -H "Authorization: Bearer $T" "https://$TEST_DOMAIN/api/v1/accounts/$id/statuses?limit=40"
    curl -fsS -H "Authorization: Bearer $T" "https://$TEST_DOMAIN/api/v1/timelines/home?limit=40"
  } | jq -r --arg s "$SINCE" --arg me "$id" '.[] | select(.account.id == $me and .created_at >= $s and .reblog == null) | .id' | sort -u)
  echo "account $id: $(wc -w <<<"$ids" | tr -d ' ') test post(s) since $SINCE"
  for sid in $ids; do
    code=$(curl -sS -o /dev/null -w '%{http_code}' -X DELETE -H "Authorization: Bearer $T" "https://$TEST_DOMAIN/api/v1/statuses/$sid")
    case "$code" in
      200) echo "deleted $sid" ;;
      404) ;;
      429) echo "rate limited, left $sid for next time"; left=$((left + 1)) ;;
      *) echo "could not delete $sid (HTTP $code)"; left=$((left + 1)) ;;
    esac
  done
done
# Undo any follows between the two test accounts
if [ "${#ids_of[@]}" -eq 2 ]; then
  curl -fsS -X POST -H "Authorization: Bearer $T1" "https://$TEST_DOMAIN/api/v1/accounts/${ids_of[1]}/unfollow" > /dev/null && echo "unfollowed (1 -> 2)"
  curl -fsS -X POST -H "Authorization: Bearer $T2" "https://$TEST_DOMAIN/api/v1/accounts/${ids_of[0]}/unfollow" > /dev/null && echo "unfollowed (2 -> 1)"
fi
if [ "$left" -gt 0 ]; then echo "::warning::$left test post(s) could not be deleted yet; the next run will try again"; fi
exit 0
