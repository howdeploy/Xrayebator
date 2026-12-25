#!/usr/bin/env bash
# Регрессия: update.sh не должен перезаписывать пользовательские DNS-серверы
# (UDP IPv4/IPv6, явные схемы Xray, JSON-объекты) обратно на DoH Local, но
# обязан по-прежнему мигрировать пустой DNS, голый localhost и legacy https://.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

fail() { echo "FAIL: $*" >&2; exit 1; }
pass() { echo "✓ $*"; }

bash -n update.sh || fail "update.sh syntax error"

# Извлекаем чистую функцию из update.sh без запуска самого скрипта обновления.
FUNC_DEF=$(awk '/^_update_classify_dns_pure\(\)/,/^}/' update.sh)
[[ -n "$FUNC_DEF" ]] || fail "_update_classify_dns_pure not found in update.sh"
eval "$FUNC_DEF"

WORKDIR=$(mktemp -d /tmp/xrayebator-dns-classify.XXXXXX)
trap 'rm -rf "$WORKDIR"' EXIT

assert_class() {
  local name="$1"
  local expected="$2"
  local json="$3"
  local cfg="$WORKDIR/${name}.json"
  printf '%s\n' "$json" > "$cfg"
  local actual
  actual=$(_update_classify_dns_pure "$cfg")
  [[ "$actual" == "$expected" ]] \
    || fail "$name: expected '$expected', got '$actual'"
  pass "$name -> $actual"
}

assert_class "adguard_local"       "adguard_local" '{"dns":{"servers":["127.0.0.1"]}}'
assert_class "doh_local"           "doh_local"     '{"dns":{"servers":["https+local://1.1.1.1/dns-query","localhost"]}}'
assert_class "adguard_dns"         "adguard_dns"   '{"dns":{"servers":["https://dns.adguard-dns.com/dns-query"]}}'
assert_class "udp_ipv4"            "custom"        '{"dns":{"servers":["1.1.1.1","8.8.8.8","localhost"]}}'
assert_class "udp_ipv4_port"       "custom"        '{"dns":{"servers":["127.0.0.53:53","1.1.1.1"]}}'
assert_class "udp_ipv6"            "custom"        '{"dns":{"servers":["2606:4700:4700::1111","localhost"]}}'
assert_class "udp_ipv6_port"       "custom"        '{"dns":{"servers":["[2606:4700:4700::1111]:53","localhost"]}}'
assert_class "bare_hostname"       "custom"        '{"dns":{"servers":["dns.example.com","localhost"]}}'
assert_class "bare_hostname_port"  "custom"        '{"dns":{"servers":["dns.example.com:53","localhost"]}}'
assert_class "single_label_host"   "custom"        '{"dns":{"servers":["coredns","localhost"]}}'
assert_class "udp_scheme"          "custom"        '{"dns":{"servers":["udp://1.1.1.1","localhost"]}}'
assert_class "udp_local_scheme"    "custom"        '{"dns":{"servers":["udp+local://1.1.1.1","localhost"]}}'
assert_class "tcp_scheme"          "custom"        '{"dns":{"servers":["tcp://1.1.1.1","localhost"]}}'
assert_class "tcp_local"           "custom"        '{"dns":{"servers":["tcp+local://1.1.1.1","localhost"]}}'
assert_class "quic_local_scheme"   "custom"        '{"dns":{"servers":["quic+local://dns.google","localhost"]}}'
assert_class "h2c_scheme"          "custom"        '{"dns":{"servers":["h2c://1.1.1.1/dns-query","localhost"]}}'
assert_class "h2c_local_scheme"    "custom"        '{"dns":{"servers":["h2c+local://1.1.1.1/dns-query","localhost"]}}'
assert_class "fakedns"             "custom"        '{"dns":{"servers":["fakedns","1.1.1.1"]}}'
assert_class "fakedns_others"      "custom"        '{"dns":{"servers":["fakedns+others","1.1.1.1"]}}'
assert_class "server_object"       "custom"        '{"dns":{"servers":[{"address":"1.1.1.1","port":53},"localhost"]}}'
assert_class "missing_dns"         "migrate"       '{}'
assert_class "empty_servers"       "migrate"       '{"dns":{"servers":[]}}'
assert_class "bare_localhost"      "migrate"       '{"dns":{"servers":["localhost"]}}'
assert_class "legacy_https"        "migrate"       '{"dns":{"servers":["https://1.1.1.1/dns-query","localhost"]}}'
assert_class "unsupported_tls_loc" "migrate"       '{"dns":{"servers":["tls+local://1.1.1.1","localhost"]}}'
assert_class "unsupported_tls"     "migrate"       '{"dns":{"servers":["tls://1.1.1.1","localhost"]}}'
assert_class "unsupported_quic"    "migrate"       '{"dns":{"servers":["quic://1.1.1.1","localhost"]}}'
# Xray разбирает схемы и служебные значения без учёта регистра (EqualFold), а
# имена хостов с подчёркиванием принимает как DomainAddress — перезаписывать
# их нельзя.
assert_class "uppercase_scheme"     "custom"        '{"dns":{"servers":["H2C://1.1.1.1/dns-query"]}}'
assert_class "uppercase_udp"        "custom"        '{"dns":{"servers":["UDP://1.1.1.1"]}}'
assert_class "uppercase_fakedns"    "custom"        '{"dns":{"servers":["FakeDNS"]}}'
assert_class "uppercase_localhost"  "migrate"       '{"dns":{"servers":["LocalHost"]}}'
assert_class "uppercase_doh_local"  "doh_local"     '{"dns":{"servers":["HTTPS+LOCAL://1.1.1.1/dns-query"]}}'
assert_class "underscore_hostname"  "custom"        '{"dns":{"servers":["my_dns.local"]}}'
assert_class "underscore_label"     "custom"        '{"dns":{"servers":["_dns._tcp.example.com"]}}'
assert_class "uppercase_hostname"   "custom"        '{"dns":{"servers":["DNS.Example.COM"]}}'

grep -Fq 'DNS_CLASS=$(_update_classify_dns_pure "$CONFIG_FILE")' update.sh \
  || fail "update.sh does not wire _update_classify_dns_pure into DNS migration block"

echo "PASS: update.sh preserves custom DNS servers and migrates legacy/empty DNS"
