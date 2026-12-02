#!/usr/bin/env bash
# CLI-контракт каскада: xrayebator cascade status|on|off|upstream.
#
# Проверяем поведение, которое нужно GUI и автоматизации: только JSON на stdout,
# валидация upstream до записи, отказ не портит прежнее состояние, off убирает
# теги каскада и возвращает catch-all в direct.
#
# Сеть, systemd и firewall не трогаются: подменяются backup_config,
# safe_restart_xray и fix_xray_permissions, как в соседних lifecycle-тестах.
set -u
cd "$(dirname "$0")/.."

fail() { echo "✗ $1"; exit 1; }
pass() { echo "✓ $1"; }

command -v jq >/dev/null 2>&1 || fail "jq required (CI installs it)"

TMP_ROOT="$(mktemp -d)"
trap 'rm -rf "$TMP_ROOT"' EXIT

export BACKENDS_ROOT="$TMP_ROOT/xrayebator"
export LOCK_FILE="$TMP_ROOT/xrayebator.lock"
export PROFILES_DIR="$TMP_ROOT/profiles"
export CONFIG_FILE="$TMP_ROOT/config.json"
export UPSTREAMS_DIR="$TMP_ROOT/upstreams"
export CASCADE_ACTIVE_FILE="$TMP_ROOT/.cascade_active"
mkdir -p "$PROFILES_DIR" "$UPSTREAMS_DIR"

cat > "$CONFIG_FILE" <<'JSON'
{
  "inbounds": [],
  "outbounds": [
    {"tag": "direct", "protocol": "freedom"},
    {"tag": "block", "protocol": "blackhole"}
  ],
  "routing": {"rules": [
    {"type": "field", "network": "tcp,udp", "outboundTag": "direct"}
  ]}
}
JSON

# shellcheck disable=SC1091
source ./xrayebator || fail "source ./xrayebator failed"

# Хостовые операции заменяем: тест про JSON-контракт, а не про systemd.
backup_config() { cp "$CONFIG_FILE" "$TMP_ROOT/backup.json"; printf -v "$2" '%s' "$TMP_ROOT/backup.json"; }
safe_restart_xray() { return 0; }
fix_xray_permissions() { return 0; }

# ── 1. status без настроенного upstream ──
out=$(cascade_status_command) || fail "status on empty"
jq -e '.ok == true and .configured == false and .enabled == false and .upstream == null' \
  <<<"$out" >/dev/null || fail "empty status shape: $out"
pass "status reports configured=false when no upstream is set"

# ── 2. upstream через JSON-файл ──
cat > "$TMP_ROOT/up.json" <<'JSON'
{"address": "203.0.113.9", "port": 25443, "uuid": "11111111-1111-4111-8111-111111111111",
 "transport": "xhttp", "sni": "example.com", "public_key": "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
 "short_id": "ab12cd34", "fingerprint": "firefox", "xhttp_path": "/xhttp", "xhttp_host": "example.com"}
JSON
out=$(cascade_upstream_command --file "$TMP_ROOT/up.json") || fail "upstream from file"
jq -e '.ok == true and .configured == true and .enabled == false
       and .address == "203.0.113.9" and .port == 25443
       and .transport == "xhttp" and .sni == "example.com"' <<<"$out" >/dev/null \
  || fail "upstream status shape: $out"
[[ -f "$UPSTREAMS_DIR/cascade.json" ]] || fail "upstream file not written"
# MSYS (Git Bash) всегда отдаёт 644 независимо от chmod, поэтому проверку прав
# выполняем только на Linux — там же, где набор и гоняется в CI.
if [[ ${OSTYPE:-} != msys* ]]; then
  [[ "$(stat -c '%a' "$UPSTREAMS_DIR/cascade.json")" == "600" ]] || fail "upstream must be 0600"
fi
pass "upstream --file validates and stores 0600"

# ── 3. невалидный upstream не должен затирать рабочий ──
before=$(cat "$UPSTREAMS_DIR/cascade.json")
out=$(cascade_upstream_command --file /nonexistent.json 2>/dev/null)
[[ "$(jq -r '.ok' <<<"$out")" == "false" ]] || fail "missing file must fail: $out"
[[ "$(cat "$UPSTREAMS_DIR/cascade.json")" == "$before" ]] || fail "failed upstream must not overwrite"
pass "failed upstream leaves the previous one intact"

# ── 4. on применяет outbound и catch-all ──
# 2>/dev/null: цветные строки прогресса _cascade_apply_current_upstream идут в
# stderr, и тест проверяет именно JSON-контракт stdout.
out=$(cascade_on_command 2>/dev/null) || fail "cascade on"
jq -e '.ok == true and .enabled == true' <<<"$out" >/dev/null || fail "on status: $out"
jq -e '[.outbounds[] | select(.tag == "cascade-upstream")] | length == 1' "$CONFIG_FILE" >/dev/null \
  || fail "cascade-upstream outbound missing"
jq -e '[.routing.rules[] | select(.outboundTag == "cascade-upstream" and (.network // "") == "tcp,udp")] | length == 1' \
  "$CONFIG_FILE" >/dev/null || fail "catch-all must point at cascade-upstream"
pass "on installs the outbound and moves the catch-all"

# ── 5. off убирает теги каскада и возвращает direct ──
out=$(cascade_off_command 2>/dev/null) || fail "cascade off"
jq -e '.ok == true and .enabled == false' <<<"$out" >/dev/null || fail "off status: $out"
jq -e '[.outbounds[] | select(.tag == "cascade-upstream" or .tag == "cascade-fragment")] | length == 0' \
  "$CONFIG_FILE" >/dev/null || fail "off must remove cascade outbounds"
jq -e '[.routing.rules[] | select((.outboundTag // "") == "cascade-upstream")] | length == 0' \
  "$CONFIG_FILE" >/dev/null || fail "off must remove cascade rules"
jq -e '[.routing.rules[] | select(.outboundTag == "direct" and (.network // "") == "tcp,udp")] | length == 1' \
  "$CONFIG_FILE" >/dev/null || fail "catch-all must return to direct"
pass "off removes cascade tags and returns the catch-all to direct"

# ── 6. повторный on идемпотентен (нет дублей правил) ──
cascade_on_command >/dev/null || fail "second on"
cascade_on_command >/dev/null || fail "third on"
dups=$(jq -r '.routing.rules | map(tostring) | group_by(.) | map(select(length > 1)) | length' "$CONFIG_FILE")
[[ "$dups" == "0" ]] || fail "cascade on duplicated routing rules"
jq -e '[.outbounds[] | select(.tag == "cascade-upstream")] | length == 1' "$CONFIG_FILE" >/dev/null \
  || fail "duplicate cascade-upstream outbound"
pass "repeated on stays idempotent"

cascade_off_command >/dev/null

# ── 7. неизвестная подкоманда ──
out=$(cascade_command bogus 2>/dev/null)
[[ "$(jq -r '.ok' <<<"$out")" == "false" ]] || fail "unknown subcommand must fail"
pass "unknown subcommand answers JSON with ok=false"

# ── 8. диспетчер знает команду cascade ──
grep -Eq '^[[:space:]]*cascade\)' xrayebator || fail "dispatcher does not register cascade"
grep -q 'cascade status' xrayebator || fail "help does not mention cascade status"
pass "CLI dispatcher and help expose cascade"

echo
echo "✓ cascade CLI: JSON contract, validation, idempotence and off-allocation are consistent"
