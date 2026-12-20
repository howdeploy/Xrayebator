#!/usr/bin/env bash
# Регрессия: в install.sh доменные и протокольные block-правила
# (geosite:category-ads-all, bittorrent) должны стоять выше IP-правила
# geoip:private при domainStrategy=IPIfNonMatch.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

fail() { echo "FAIL: $*" >&2; exit 1; }
pass() { echo "✓ $*"; }

bash -n install.sh || fail "install.sh syntax error"

ads_line=$(grep -n '"geosite:category-ads-all"' install.sh | head -n1 | cut -d: -f1)
bt_line=$(grep -n '"bittorrent"' install.sh | head -n1 | cut -d: -f1)
priv_line=$(grep -n '"geoip:private"' install.sh | head -n1 | cut -d: -f1)

[[ -n "$ads_line" && -n "$bt_line" && -n "$priv_line" ]] \
  || fail "missing expected routing rules in install.sh (ads=$ads_line bt=$bt_line priv=$priv_line)"

(( ads_line < priv_line )) \
  || fail "geosite:category-ads-all (L$ads_line) must precede geoip:private (L$priv_line)"
(( bt_line < priv_line )) \
  || fail "bittorrent (L$bt_line) must precede geoip:private (L$priv_line)"

pass "install.sh routing order: ads (L$ads_line) & bittorrent (L$bt_line) precede geoip:private (L$priv_line)"
echo "PASS: install.sh places domain/protocol block rules before geoip:private"
