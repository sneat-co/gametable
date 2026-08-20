#!/usr/bin/env bash
#
# Provision one real Competios competition for a GameTable venue, through the
# live organiser Event desk.
#
# WHY THIS EXISTS
# ---------------
# The Competitions tab on gametable.space reads Competios' public Event and
# Tournament projections (web/src/api/competios-api.ts). Those routes work in
# production, but the catalogue is empty: no Event has ever been created. The
# operator UI that will create one is the-gathering-pilot task-10 and is not
# built yet, so this script is the interim path — it does exactly what that UI
# will do, against the same live API, and prints the canonical path to link.
#
# Every organiser route requires a Firebase ID token for project sneat-eur3-1
# verified server-side. An agent cannot mint one; a signed-in human can. That
# is the only founder-gated step here.
#
# HOW TO GET A TOKEN
# ------------------
# Sign in on https://gametable.space, then in the browser console:
#
#   await firebase.auth().currentUser.getIdToken()
#
# (or, in the app's own console, `await getSneatIdToken()` from web/src/auth.ts)
# Tokens last one hour. Export it and run this script:
#
#   export SNEAT_ID_TOKEN='eyJ...'
#   ./scripts/provision-competios-demo.sh
#
# CONTRACT NOTES verified against production on 2026-08-20
# --------------------------------------------------------
#   * Event and Tournament IDs travel in the path as raw base64url (no
#     padding). A raw ID in the path is a 404.
#   * Idempotency-Key must match ^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$ — at least
#     8 characters. It is required on every POST.
#   * A board game is classified kind=sport, sportKey=other, otherSport=<name>;
#     "other" is the only descriptor with allowsOther.
#   * A free tournament must not ask for the "direct" fulfilment mode: a
#     zero-amount offer with fulfilmentMode=direct is rejected.
#   * Re-running with the same IDEMPOTENCY_PREFIX replays rather than
#     duplicating.

set -euo pipefail

API="${SNEAT_API_BASE:-https://api.sneat.cloud}/v0/api4competios/v1"
VENUE_SLUG="${VENUE_SLUG:-the-gathering}"
EVENT_SLUG="${EVENT_SLUG:-the-gathering-lorcana-summer-cup}"
EVENT_NAME="${EVENT_NAME:-Lorcana Summer Cup}"
GAME_NAME="${GAME_NAME:-Disney Lorcana}"
TOURNAMENT_SLUG="${TOURNAMENT_SLUG:-main}"
TOURNAMENT_NAME="${TOURNAMENT_NAME:-Main Bracket}"
CAPACITY="${CAPACITY:-8}"
IDEMPOTENCY_PREFIX="${IDEMPOTENCY_PREFIX:-gametable-demo-01}"

# Entrant display names. Override with ENTRANTS="Name One|Name Two|...".
IFS='|' read -r -a ENTRANT_NAMES <<< "${ENTRANTS:-Player 1|Player 2|Player 3|Player 4|Player 5|Player 6|Player 7|Player 8}"

if [[ -z "${SNEAT_ID_TOKEN:-}" ]]; then
  echo "SNEAT_ID_TOKEN is not set. See the header of this script." >&2
  exit 2
fi

b64url() { printf '%s' "$1" | basenc --base64url 2>/dev/null | tr -d '=' || printf '%s' "$1" | base64 | tr '+/' '-_' | tr -d '=\n'; }
jqp() { python3 -c "import json,sys; d=json.load(sys.stdin); print($1)"; }

# call METHOD PATH IDEMPOTENCY_SUFFIX [BODY]
# Prints the response body. Exits non-zero, with the body on stderr, on failure.
call() {
  local method="$1" path="$2" key_suffix="$3" body="${4:-}"
  local args=(-sS -X "$method" "${API}${path}"
    -H "Authorization: Bearer ${SNEAT_ID_TOKEN}"
    -H 'Content-Type: application/json'
    -w '\n%{http_code}')
  if [[ -n "$key_suffix" ]]; then
    args+=(-H "Idempotency-Key: ${IDEMPOTENCY_PREFIX}.${key_suffix}")
  fi
  [[ -n "$body" ]] && args+=(--data "$body")

  local response status payload
  response="$(curl "${args[@]}")"
  status="${response##*$'\n'}"
  payload="${response%$'\n'*}"
  if [[ "$status" != 2* ]]; then
    echo "FAILED ${method} ${path} -> HTTP ${status}" >&2
    echo "$payload" >&2
    exit 1
  fi
  printf '%s' "$payload"
}

echo "==> 1/5  Which Spaces may you create an Event in?"
SPACES="$(call GET /organiser/event-spaces '')"
echo "$SPACES" | python3 -m json.tool

if [[ -z "${SPACE_ID:-}" ]]; then
  SPACE_ID="$(printf '%s' "$SPACES" | jqp 'd[0]["spaceID"] if d else ""')"
fi
if [[ -z "$SPACE_ID" ]]; then
  echo "No Space available to this account. Create the venue Space first, or set SPACE_ID." >&2
  exit 1
fi
echo "    using SPACE_ID=${SPACE_ID}"

echo "==> 2/5  Create the Event and its primary Tournament"
CREATE_BODY="$(python3 - "$SPACE_ID" "$EVENT_SLUG" "$EVENT_NAME" "$GAME_NAME" "$TOURNAMENT_SLUG" "$TOURNAMENT_NAME" "$CAPACITY" <<'PY'
import json, sys
space, slug, name, game, tslug, tname, capacity = sys.argv[1:8]
print(json.dumps({
    "expectedVersion": 0,
    "ownerSpaceID": space,
    "slug": slug,
    "name": name,
    "description": f"{game} tournament run on site.",
    # A board game is not in Competios' sport vocabulary; "other" is the only
    # descriptor that accepts a free-text name.
    "kind": "sport",
    "sportKey": "other",
    "otherSport": game,
    "primaryTournament": {
        "name": tname,
        "slug": tslug,
        "activityKey": "organiser-scored",
        "entryKind": "individual",
        "format": "single-elimination",
        "capacity": int(capacity),
        "admission": "invite-only",
        # Free. fulfilmentMode is deliberately left unset: "direct" is refused
        # for a zero-amount offer.
        "price": {"amountMinor": 0, "currency": "EUR"},
    },
}))
PY
)"
EVENT="$(call POST /organiser/events create "$CREATE_BODY")"
EVENT_ID="$(printf '%s' "$EVENT" | jqp 'd["eventID"]')"
EVENT_VERSION="$(printf '%s' "$EVENT" | jqp 'd["version"]')"
TOURNAMENT_ID="$(printf '%s' "$EVENT" | jqp 'd["primaryTournamentId"]')"
CANONICAL_PATH="$(printf '%s' "$EVENT" | jqp 'd["canonicalPath"]')"
COMPETITION_VERSION="$(printf '%s' "$EVENT" | jqp 'd["tournaments"][0]["competitionVersion"]')"
TOURNAMENT_VERSION="$(printf '%s' "$EVENT" | jqp 'd["tournaments"][0]["version"]')"
EVENT_SEG="$(b64url "$EVENT_ID")"
TOURNAMENT_SEG="$(b64url "$TOURNAMENT_ID")"
echo "    eventID=${EVENT_ID} canonicalPath=${CANONICAL_PATH}"

echo "==> 3/5  Enrol ${#ENTRANT_NAMES[@]} organiser-entered entrants"
for index in "${!ENTRANT_NAMES[@]}"; do
  entrant="${ENTRANT_NAMES[$index]}"
  entry_number="$((index + 1))"
  ENROLL_BODY="$(python3 - "$COMPETITION_VERSION" "$entry_number" "$entrant" <<'PY'
import json, sys
version, number, name = sys.argv[1:4]
# EntryID and ParticipantID are organiser-chosen and stable, so a replay of the
# same command is a null action rather than a duplicate entrant.
print(json.dumps({
    "expectedCompetitionVersion": int(version),
    "entryID": f"entry-{int(number):02d}",
    "participantID": f"participant-{int(number):02d}",
    "displayName": name,
    "publicDisplayName": True,
}))
PY
)"
  RESULT="$(call POST "/organiser/events/${EVENT_SEG}/tournaments/${TOURNAMENT_SEG}/entries" "entry.${entry_number}" "$ENROLL_BODY")"
  COMPETITION_VERSION="$(printf '%s' "$RESULT" | jqp 'd["competitionVersion"]')"
  echo "    enrolled ${entrant} (competitionVersion now ${COMPETITION_VERSION})"
done

echo "==> 4/5  Lock enrolment — this is what generates the fixtures"
LOCK_BODY="$(python3 -c "import json,sys; print(json.dumps({'expectedCompetitionVersion': int(sys.argv[1]), 'policy': 'random', 'randomSeed': 20260820}))" "$COMPETITION_VERSION")"
LOCKED="$(call POST "/organiser/events/${EVENT_SEG}/tournaments/${TOURNAMENT_SEG}/lock" lock "$LOCK_BODY")"
TOURNAMENT_VERSION="$(printf '%s' "$LOCKED" | jqp 'd["version"]')"
echo "    contests: $(printf '%s' "$LOCKED" | jqp 'len(d.get("contests") or [])')"

echo "==> 5/5  Publish the Event — until this runs it is not publicly readable"
PUBLISH_BODY="$(python3 - "$EVENT_VERSION" "$TOURNAMENT_ID" "$TOURNAMENT_VERSION" <<'PY'
import json, sys
event_version, tournament_id, tournament_version = sys.argv[1:4]
print(json.dumps({
    "expectedEventVersion": int(event_version),
    "expectedTournamentVersions": {tournament_id: int(tournament_version)},
}))
PY
)"
call POST "/organiser/events/${EVENT_SEG}/publish" publish "$PUBLISH_BODY" > /dev/null

echo
echo "==> Verifying the public projection (the only check that proves the demo works)"
PUBLIC_URL="${API}/public${CANONICAL_PATH}"
STATUS="$(curl -sS -o /tmp/competios-public.json -w '%{http_code}' "$PUBLIC_URL")"
if [[ "$STATUS" != "200" ]]; then
  echo "PUBLIC READ FAILED: ${PUBLIC_URL} -> HTTP ${STATUS}" >&2
  cat /tmp/competios-public.json >&2
  exit 1
fi
python3 -m json.tool < /tmp/competios-public.json

cat <<EOF

Done. The Event is live and publicly readable at:

  ${PUBLIC_URL}
  ${API}/public${CANONICAL_PATH}/tournaments/${TOURNAMENT_SLUG}

To make it appear on the venue's Competitions tab, link the canonical path.
On https://gametable.space, in the browser console:

  localStorage.setItem(
    'gametable_competios_paths_${VENUE_SLUG}',
    JSON.stringify(['${CANONICAL_PATH}'])
  );

then reload /v/${VENUE_SLUG}/competitions.

NOTE: the browser read needs gametable.space on the Competios mount's origin
allowlist. That is sneat-go branch competios-allow-gametable-origin; until it
is merged and deployed, a browser fetch from gametable.space is answered 403.
EOF
