# 配置

[← 返回 README](../../README.zh-CN.md) · [English](../configuration.md) · [Русский](../ru/configuration.md)

章节：[前置条件](#前置条件与已测试系统) · [环境变量](#安装脚本的环境变量) · [防火墙与主机网络设置](#防火墙与主机网络设置) ·
[级联](#级联与上游节点) ·
[Self-steal](#自有域名与-self-steal-挡板) · [域名与 DNS](#域名与-dns)

---

## 前置条件与已测试系统

安装脚本有以下硬性前置条件：

- root 权限，或能够通过 `sudo` 获取 root 的用户；
- Bash（使用 Bash 运行 `install.sh` 和管理器，不要使用 `sh`）；
- 基于 apt 的 Debian/Ubuntu 类系统，具有 `apt`/`apt-get`；
- 正常运行的 systemd 环境（`systemctl` 和 `/run/systemd/system`）。

支持的系统家族比下面的版本更宽，但当前验证矩阵覆盖：

| 发行版 | 已测试版本 |
|---|---|
| Debian | 12、13 |
| Ubuntu | 22.04、24.04 |

实际部署的基础条件是 KVM 类 VPS、正常 DNS、出站 HTTPS 和可连接的 SSH。没有 systemd 的容器会被安装脚本拒绝，不会被部分配置。

## 安装脚本的环境变量

| 变量 | 取值 | 作用 |
|---|---|---|
| `XRAY_FORCE_IPV4` | `1` | 强制通过 IPv4 下载 Xray 发行版 |
| `XRAY_DOWNLOAD_PROXY` | 代理 URL | 通过 HTTP 或 SOCKS 代理下载内核 |
| `XRAY_LOCAL_ZIP` | 文件路径 | 使用本地内核 ZIP，不再下载 |
| `XRAY_LOCAL_DGST` | 文件路径 | 使用本地 `.dgst` SHA-256 清单 |

当 GitHub Releases 无法访问时：

```bash
XRAY_FORCE_IPV4=1 XRAY_DOWNLOAD_PROXY=socks5h://127.0.0.1:1080 \
  sudo -E bash ./xrayebator-install.sh
```

也可以通过其他渠道先下载官方 ZIP 和 `.dgst`，然后传入本地路径。SHA-256 校验是强制的，无法关闭：

```bash
XRAY_LOCAL_ZIP=/tmp/Xray-linux-64.zip \
XRAY_LOCAL_DGST=/tmp/Xray-linux-64.zip.dgst \
  sudo -E bash ./xrayebator-install.sh
```

## 防火墙与主机网络设置

Xrayebator 不会更改主机的 TCP 拥塞控制算法，也不会写入或应用系统级 `sysctl` 参数。
主机网络设置始终由 VPS 管理员控制。

从旧版本升级到 v3.0 时会执行一次性迁移。它只删除由 Xrayebator 创建且内容完全匹配的旧调优
文件或配置块，并立即把正在使用的 BBR 切换到 `cubic`（若不可用则使用 `reno`）。
迁移不会修改其他 sysctl 文件；如果发现外部配置仍启用 BBR，它会报告该文件并在下次启动时重试。
被删除的项目自有文件会备份到 `/usr/local/etc/xray/backups/`。即使实时切换失败，也不会恢复这些
持久化设置，从而避免服务器重启后再次启用该算法。

安装程序会自行管理 UFW，并在启用前处理 SSH 锁定风险：

1. 从监听 socket 检测活动 SSH 端口，并在可用时检查 `sshd -T` 与 SSH 配置；
2. 确认该端口已经放行，或在启用 UFW 前先放行；
3. 只把 Xrayebator 创建的规则记录在 root-owned 的 `/usr/local/etc/xray/.ufw_owned` 清单中；
4. 如果无法确定或安全放行 SSH 端口，保持非活动 UFW 关闭，而不应用可能锁死 VPS 的 deny 策略。

如果 UFW 已经启用或通过 SSH 安全检查后被启用，安装程序会加入以下项目服务 TCP 端口：
`22, 80, 443, 8443, 2053, 2083, 2087, 8080, 2096, 8880, 9443/tcp`。这不表示 SSH 必须使用 22 端口；请对比安装前后的 numbered rules。Xrayebator 自己创建的规则会在卸载时移除，安装前已存在的规则不受影响。

## 主菜单

| 项 | 作用 |
|---|---|
| `1` | 手工创建配置档：单条线路或一组线路 |
| `2` | 删除配置档及其入站 |
| `3` | 显示配置档的连接信息 |
| `4` | 管理配置档：SNI、指纹、端口、advanced |
| `5` | 就地把单路由（legacy）配置档升级为后量子 VLESS Encryption，沿用其原有传输方式；多路由配置档会被拒绝（它本就含独立的 legacy/PQ 路由——请改用 `profile-pq` 或 GUI 的「PQ」对话框） |
| `6` | HAPP 订阅：7 条线路的配置档、public TLS、链接、二维码、吊销 |
| `7` | 分流路由（Bypass）：选中域名（银行、电商、Steam 等）直连，不走隧道 |
| `8` | 级联与上游节点 |
| `9` | 自有域名与 self-steal 挡板 |
| `10` | 部署出站服务器，使本 VPS 成为级联的境外节点 |
| `11` | Hysteria 2 后端：安装/状态/客户端链接/卸载（高速 UDP 传输） |
| `12` | AmneziaWG 后端（默认 3.1）：安装/状态/客户端配置/卸载（系统级 VPN） |
| `13` | 所有后端的统一状态 |
| `14` | Telegram 通知：配置、测试、启用/停用、监控状态 |
| `0` | 退出 |

操作项从 `1` 到 `14` 连续编号；`0` 用于退出程序。

端口和 SNI 是共享入站的设置，修改它们可能影响同一端口上的其他配置档。指纹是配置档/线路级别的客户端参数，修改它不会重启 Xray，也不会影响其他线路。任何修改之后，请在客户端强制刷新订阅，或通过 `3) Подключиться по профилю` 重新获取原始线路。

## 命令

| 命令 | 作用 |
|---|---|
| `sudo xrayebator` | 打开交互菜单 |
| `sudo xrayebator update` | 仅更新 **Xray-core 内核** |
| `sudo xrayebator update <branch>` | 从规范 raw 仓库分支 self-update 管理器，继续使用新脚本，然后更新 Xray-core；分支写入 `.current_branch` 固定，供后续 GUI 更新使用 |
| `sudo xrayebator probe-test` | 更换 SNI 前，从 VPS 检查其可达性 |
| `sudo xrayebator channel-test [--name 名称] [--url URL] [--timeout S] [--transport T]` | 检查配置档的通道**是否真的可用**：对每条线路都启动一个本地 Xray 客户端（回环地址上的 SOCKS5），使用订阅链接中的参数，并通过它发出一个真实的互联网请求；JSON 包含 `working`/`checked`，以及每条线路的 `ok`、`http`、`ms`、`pq` 和客户端日志尾部。**不涉及 Let's Encrypt**——Reality 与 VLESS Encryption 自成一体，因此在 `http_tls` 订阅上、在任何证书签发之前都能工作，PQ 线路同样会被检查。实机运行：8/8 条线路，152–252 ms |
| `sudo xrayebator quickstart --email <邮箱>` | 桌面 GUI 使用的一次性部署路径：执行广泛设置/迁移，在 `8443` 配置 IP-TLS endpoint，创建带 `schema_version: 3` 和 7 条线路的标准 HAPP 配置档；输出带 `subscription_url` 的 JSON。非交互迁移是 best-effort，请检查最终配置档与服务。额外标志：`--pq` —— 为配置档在 tcp 上添加 PQ 线路（默认**关闭**：不具备 ML-KEM 的客户端连接不上 PQ 端口；结果见 JSON 的 `pq_route`），`--without-pq` —— 显式关闭，`--dns01-domain D --dns01-provider cloudflare\|route53 (--dns01-secret-file F \| --dns01-secret-stdin)` —— 凭据以 `0600` 文件或 stdin 传入（在 `/proc` 中不可见），`--dns01-token T \| --dns01-aws-access-key-id K --dns01-aws-secret-access-key S` —— 兼容但在 `ps` 中可见的写法 —— 部署期的 DNS-01 回退。DNS-01 参数在任何系统改动**之前**校验：参数集合不完整会返回 `{"ok":false,…}` 且不做任何改动 |
| `sudo xrayebator quickstart --without-email` | 相同的一次性部署路径，但不提供 ACME 联系邮箱；Certbot 使用 `--register-unsafely-without-email`，因此没有续期通知或邮箱恢复。若 Let's Encrypt 无法通过 http-01 验证 IP（validation 主机被服务商在 80 端口上游拦截），部署不会失败而是降级为 `http_tls`：订阅以 HTTP 发布，JSON 携带 `degraded:true`，解除 80 端口封锁后重新部署即恢复 HTTPS |
| `sudo xrayebator inspect --json` | GUI 导入时使用的只读安装检查：返回 Xray、配置档和订阅标记状态；不会安装、迁移或修改配置 |
| `sudo xrayebator happ-setup` | 已有安装的精简 HAPP 路径：确保订阅服务和可用的多线路配置档；缺少订阅域或端口标记时，会先验证 `8443` 的产品 IP-TLS endpoint，否则失败 |
| `quickstart` http_tls 模式 | 最后手段——只有当 http-01 与 DNS-01 都未成功时才发生：若 Let's Encrypt 无法对 IP 执行 http-01 验证（validation 主机报 `Connection reset by peer`——通常是服务商对境外来源过滤 80 端口）**且**未请求 DNS-01，部署不失败：订阅保持仅回环访问（完全不存在公共 URL——GUI 通过 SSH 从服务器本机的 `http://127.0.0.1:8080/sub/<token>` 加载密钥），并为后续后端生成自签证书；结果 JSON 携带 `degraded:true`、`tls_mode:"http_tls"` 与 Certbot 原因。服务器以「配置不完整」并带降级标记保存；80 端口上的 ACME challenge location 保持原位——解除封锁后重新运行 quickstart 即签发 LE 证书并把订阅切回 HTTPS |
| `sudo xrayebator kernel-guard [--status\|--enable\|--disable] [--quiet]` | 针对 CVE-2026-98432 的加固（IPv4 选项处理中的 use-after-free，CVSS 9.8，影响所有 IPv4 TCP 监听器）。`--enable` 在内核中关闭 MPTCP（`/etc/sysctl.d/99-xrayebator-netguard.conf` 中的 `net.mptcp.enabled = 0`），并按 Ubuntu 安全团队的规则丢弃带 IP 选项的入站 IPv4 TCP 报文——使用独立的 nftables 表与自己的开机单元，刻意**不用** `nftables.service`，因为其默认的 `flush ruleset` 会在开机时清掉 UFW 规则集。MPTCP 还会由迁移 `netguard_mptcp_2026` 自动关闭；丢弃 IPv4 选项则保持显式开启，因为它改变服务器接受哪些报文。`--status` 报告运行中的内核、`newer_kernel_installed`、`reboot_required`、`mptcp_enabled`、`ipv4_options_drop`、Xray-core 版本以及是否不低于 `26.10.31`（`xray_mptcp_safe`）。它是缓解措施，不是内核更新。同样提供为菜单第 16 项 |
| `sudo xrayebator ssh-protect [--status\|--enable\|--disable] [--unban IP\|--prune-ignore] [--quiet]` | SSH 防爆破保护：安装 `fail2ban`，启用基于 journald 的 `sshd` 规则（10 分钟内 4 次失败 → 封禁 30 分钟，屡犯最长一天），并在 `sshd_config.d` 写入 `MaxAuthTries 3` / `LoginGraceTime 30`。**密码登录保持启用** —— 桌面 GUI 通过它管理服务器，改用密钥属于运营者的独立决定。幂等：drop-in 先经 `sshd -t` 校验，`ssh` 只 `reload` 不 `restart`，已打开的 GUI 会话不会被断开。`install.sh` 与 `quickstart` 会自动启用（部署 JSON 中有 `ssh_protect`）；`--quiet` 供脚本使用。菜单第 15 项与 GUI 的**安全与 TLS**选项卡提供同一功能。实测：公开 VPS 上 24 小时 9 953 次失败（115 个地址），启用后约 72 次/小时。执行命令的地址在 24 小时内免于封禁（`ignoreip` 加过期标记；到期后由 `--prune-ignore` 经 `xrayebator-ssh-ignoreip.timer` 移除） |
| `sudo xrayebator profiles` | 以 JSON 数组输出服务器全部配置档（供桌面 GUI「服务器设置」页使用）；有效期同时包含用于服务端执行的 epoch 秒（`expire`）和用于界面显示的服务器本地日历日期（`expire_date`），因此不同时区的客户端也会显示用户选择的日期 |
| `sudo xrayebator profile-create --name 名称 [--transport tcp\|tcp-utls\|tcp-xudp\|tcp-mux\|grpc\|xhttp] [--port P] [--count N] [--expire 日期] [--without-pq]` | 非交互式创建单个或多个配置档。XHTTP 默认使用 PQ。`--without-pq` 仅适用于 XHTTP，在空闲端口或兼容入站上创建 `encryption=none` 的旧式配置档。`--expire` 接受 `YYYY-MM-DD[ HH:MM]`、epoch 秒或 13 位毫秒。只选日期时，配置档在服务器本地时区的当天 `23:59:59` 之前（含该秒）有效；指定时间时按同一服务器时区执行。过去的有效期会被拒绝；已有名称不会被覆盖——它们会进入 `errors`（GUI 在创建前也会预检名称冲突，因为删除以配置档为单位，名称唯一才能保证删除精确），打印 `{"ok":true,"names":[...],"errors":[...]}` |
| `sudo xrayebator profile-delete --name 名称` | 非交互式删除配置档；被删配置档的后端授权会立即吊销——AWG peer 从 `awg0.conf` 移除，Hysteria 密码从 `server.yaml` 移除（不会残留孤立凭据），名称可立即复用；打印 `{"ok":true,"name":"..."}` |
| `sudo xrayebator profile-revoke --name 名称 [--full]` | 重新签发订阅链接：新的 `sub_token`；带 `--full` 时还会更换该配置档所有 inbound 中的 uuid（已下载的配置立即失效），打印 JSON |
| `sudo xrayebator profile-expire --name 名称 --expire 日期\|epoch\|none` | 设置、延长或取消配置档有效期；只输入日期时，在服务器本地时区的当天 `23:59:59`（含）到期，显式输入的时间按同一时区原样使用；立即生效（已过期会移除客户端，延长则恢复），打印 JSON |
| `sudo xrayebator expire-check` | 批量应用所有已到期的有效期；幂等，无变化时不重启 Xray。由 `xrayebator-expire.timer` 每 10 分钟触发 |
| `sudo xrayebator profile-limit --name 名称 --limit 100GB\|none [--reset]` | 设置配置档的流量限额（`500MB`、`1.5GB`、`2TB`、直接写字节数、`none` 为不限量；大小写不敏感）和/或重置计数器（`--reset`）；打印 JSON |
| `sudo xrayebator traffic-check` | 读取 Stats API 计数器、按配置档累计用量并应用限额（限额耗尽的配置档会被从入站移除）。由 `xrayebator-traffic.timer` 每 5 分钟触发；幂等——无变化时不改动配置 |
| `sudo xrayebator profile-pq --name 名称 [--transport tcp\|tcp-utls\|tcp-xudp\|tcp-mux\|grpc\|xhttp]` | 为配置档添加后量子 VLESS Encryption 线路（`mlkem768x25519plus`）：服务器预留一个空闲端口，并为该线路创建独立入站（密钥是服务器级的，来自 `.vless_decryption`）；JSON 包含 `port` 和现成的链接 `link`。密钥由迁移 `mlkem_keys` 生成（Xray-core 25.9.5+），没有密钥时命令返回带提示的错误 |
| `sudo xrayebator fp-change --name 名称 [--route R] --fp 指纹` | 修改配置档的指纹，打印 JSON 结果。`R` 是**从 0 开始的线路序号**（像 `tcp-pq` 这样的标签会被拒绝）；多线路配置档不带 `--route` 时命令会拒绝并提示指定 |
| `sudo xrayebator sni-change --name 名称 [--route R] --sni SNI` | 修改配置档的 SNI，并同步更新同一端口上的所有配置档，打印 JSON 结果 |
| `sudo xrayebator sni-list` | 按类别列出 `sni_list.txt` 中的候选 SNI，打印 JSON 结果（供桌面 GUI 的 SNI 对话框使用）。`sni_list.txt`（`/usr/local/etc/xray/data/sni_list.txt`）中第一条非注释行是新配置档的默认 SNI（`www.cloudflare.com`）。管理器现在会**从服务器本机验证该 SNI 是否可达**（判定标准与 `probe-test`/监控相同），并取第一个可达的候选：Reality 会把从 dest 获取的证书交给客户端，因此不可达的 dest 会卡住握手，而配置本身仍然有效。若全部不可达，则保留原先的默认值——探测不会因此弄坏已有部署 |
| `sudo xrayebator port-change --name 名称 [--route R] --port 端口\|random` | 修改配置档的端口；更新入站、防火墙与订阅。客户端需要重新连接，打印 JSON 结果。`R` 是从 0 开始的线路序号（与 `fp-change`/`sni-change` 规则相同） |
| `sudo xrayebator bypass list` | 按分组列出当前分流规则（JSON） |
| `sudo xrayebator bypass add --domain D` | 向分流规则添加一个域名（JSON） |
| `sudo xrayebator bypass remove --domain D` | 从分流规则移除一个域名（JSON） |
| `sudo xrayebator bypass reset` | 清空所有自定义分流规则（JSON） |
| `sudo xrayebator bypass bundle [--group a,b,c]` | 应用默认分流分组；不带 `--group` 时重新应用全部分组（JSON） |
| `sudo xrayebator warp-setup [--force]` | 注册 Cloudflare WARP 设备并将密钥以 `0600` 保存在 `/usr/local/etc/xrayebator/warp/`；按需安装 `wgcf`。幂等（`already: true`），`--force` 重新注册。输出 JSON |
| `sudo xrayebator warp-mode all\|games-direct\|off` | 将 catch-all 指向 WARP（`all`）；`geosite:category-games` 直连、其余走 WARP（`games-direct`）；或把 catch-all 恢复为 `direct`（`off`）。备份配置、校验并重启 Xray；输出 JSON |
| `sudo xrayebator warp-status` | 以 JSON 输出 WARP 状态：`configured`、`mode`、`applied` |
| `sudo xrayebator cascade status` | 以 JSON 输出级联状态：`configured`、`enabled`、`address`、`port`、`transport`、`sni` |
| `sudo xrayebator cascade upstream --uri VLESS\|--file JSON` | 设置境外出口节点（`0600`）；替换前先校验，级联已启用时自动重新应用 |
| `sudo xrayebator cascade on\|off` | 把兜底规则切到 `cascade-upstream` 或改回 `direct`；`off` 同时移除两个级联出站及其规则 |
| `sudo xrayebator backend-status` | 以 JSON 输出多协议后端注册表状态（`{"ok":true,"backends":{…}}`） |
| `sudo xrayebator backend-start --type hysteria2\|awg` | 启动已安装但单元未激活的后端（重启或手动停止之后）：AWG 会先加载内核模块，再启动单元并验证接口；输出 JSON（本来就运行时返回 `already: true`）。GUI 的 **启动** 按钮调用的就是它 |
| `sudo xrayebator hysteria2-install [--port P] [--grant-all]` | 安装 Hysteria 2 UDP 后端：从 `HyNetworks/hysteria` 官方 release 下载二进制（SHA-256 校验）、专用 `hysteria` 服务账户、独立 systemd 单元（`CAP_NET_BIND_SERVICE`）、QUIC sysctl 缓冲、自适应 TLS（优先复用订阅的 Let's Encrypt 证书并附续期 deploy-hook，否则自签）；UDP 端口默认 443；输出 JSON（已安装时 `already: true`） |
| `sudo xrayebator hysteria2-uninstall` | 移除 Hysteria 2 后端（服务、配置、证书、防火墙规则）；JSON |
| `sudo xrayebator hysteria2-status` | Hysteria 2 后端状态（JSON） |
| `sudo xrayebator hysteria2-grant --name N` | 为配置档签发 Hysteria 2 凭据（存入配置档的 `.backends.hysteria2`）；服务端配置按全部配置档重新生成；JSON |
| `sudo xrayebator hysteria2-subbody --on\|--off` | 两个订阅主体中 `hysteria2://` 行的总开关：标志存于后端注册表，处理器每次请求都会重读，无需重启服务；JSON |
| `sudo xrayebator hysteria2-link --name N` | 以 JSON `{ok, name, link}` 输出持有授权配置档的 `hysteria2://` 链接（命名与 VLESS 路由一致，带国家旗帜） |
| `sudo xrayebator awg-install [--grant-all]` | 安装 AmneziaWG 系统级 VPN 后端（默认 3.1）：DKMS 内核模块（首选 `amnezia/ppa` PPA，回退源码编译）、`awg0` 接口与随机高位 UDP 端口、junk 参数与 Amnezia 默认值一致、`ip_forward` + MASQUERADE；模块会写入 `/etc/modules-load.d/xrayebator-awg.conf` 以便开机加载（否则重启后隧道会一直处于关闭状态）；在已安装的机器上重跑会修复运行时；JSON |
| `sudo xrayebator awg-uninstall` | 移除 AmneziaWG 后端（接口、配置、symlink、防火墙规则；软件包与模块保留在系统中）；JSON |
| `sudo xrayebator awg-status` | AmneziaWG 后端状态（JSON） |
| `sudo xrayebator awg-grant --name N` | 为配置档签发 peer（密钥对 + 预共享密钥 + `10.8.1.x` 地址，存入 `.backends.awg`）；重新生成 `awg0.conf`；JSON |
| `sudo xrayebator awg-conf --name N` | 输出配置档 peer 的客户端 `.conf`（JSON `{ok, name, conf}`）——全隧道 AllowedIPs、服务端 junk 参数、endpoint；导入 AmneziaWG/AmneziaVPN 客户端 |
| `sudo xrayebator awg-31 --on\|--off` | 切换 AWG 3.1 配置格式（`HeaderProtectionKey`、`RandomTrailers`、`S3`/`S4`）；新安装默认开启 3.1，切换会在原地补齐缺失的服务端参数，警告所有已签发的客户端 `.conf` 必须重新下载（AmneziaVPN ≥ 5.0.1.5），并带回滚地重新生成接口 |
| `sudo xrayebator dns01-setup --domain sub.example.com --provider cloudflare\|route53 [--port P] [--staging] [--secret-file F \| --secret-stdin]` | 通过 DNS-01 实现按域名的 HTTPS 订阅：不需要 80 端口，证书由 TXT 记录验证。写入 `0600` 凭据、用带 deploy-hook 的 certbot 签发证书、生成不含 `listen 80` 的 nginx vhost，并把标记切换为 `domain_tls`；打印 JSON。端口默认沿用当前订阅端口（否则 `443`），因此订阅 URL 的端口不变；`--staging` 在 Let's Encrypt 测试环境签发（`--test-cert`，不消耗生产配额）并返回 `staging:true`——客户端不信任这种证书 |
| `sudo xrayebator dns01-test --domain sub.example.com --provider cloudflare\|route53 [--secret-file F \| --secret-stdin \| --token T \| --aws-*] [--email E\|--without-email]` | 在**不改动订阅、不消耗生产配额**的前提下验证域名与 DNS 服务商令牌：仅在测试环境签发，使用独立的证书 lineage，不带 deploy-hook，也不改 nginx/标记/防火墙。JSON 返回签发者、证书到期时间、需要核对的 `_acme-challenge.<domain>` TXT 记录，失败时返回解析后的 certbot 原因 |
| `sudo xrayebator dns01-status` | DNS-01 状态：提供商、模式、域名、端口、凭据是否存在、证书剩余天数、deploy-hook 是否存在（certbot 记录为 `renew_hook`）以及订阅是否使用测试证书；打印 JSON |
| `sudo xrayebator repair-dns01 --domain sub.example.com --provider cloudflare\|route53 [--secret-file F \| --secret-stdin \| --token T \| --aws-*] [--email E] [--port P]` | 把已降级（`http_tls`）的订阅改为 DNS-01：同样通过 TXT 记录签发证书，vhost 只按 TLS server 重新渲染，标记变为 `domain_tls`。幂等：如果订阅已在 HTTPS（`ip_tls`/`domain_tls`）上，则返回 `{"ok":true,"skipped":true}` 且不做任何事；打印 JSON |
| `sudo xrayebator alerts-setup [--token T \| --secret-file F \| --secret-stdin] --chat-id C` | 接入 Telegram 通知：用 `getMe` 校验令牌、发送一条测试消息，并且**只有在投递成功之后**才保存 `alerts.json`（0600）并启用 `xrayebator-monitor.timer`；打印 JSON |
| `sudo xrayebator alerts-status` | 监控状态：配置、定时器、上次检查时间、事件以及最近一次 SNI 探测结果（不显示机器人令牌）；打印 JSON |
| `sudo xrayebator alerts-test` | 向已配置的会话发送测试消息（验证投递）；打印 JSON |
| `sudo xrayebator alerts-enable\|alerts-disable` | 启用或停用投递而不删除配置（不丢失令牌的急停开关）；打印 JSON |
| `sudo xrayebator monitor-check [--force-sni]` | 一次监控迭代——`xrayebator-monitor.timer` 每 15 分钟正是调用它：服务与后端、配置档有效期与限额、订阅存活及其 TLS 模式、服务器重启、每天一次的 SNI 探测（`--force-sni` 为计划外立即执行）；打印 JSON |
| `sudo xrayebator-update [branch]` | 运行完整的 `update.sh` 生命周期更新；无参数时显示 `.current_branch` 并打开交互式分支选择，有参数时使用该分支 |
| `sudo xrayebator-uninstall` | 移除服务与配置 |

这些 update 命令的职责有意不同：

| | `sudo xrayebator update <branch>` | `sudo xrayebator-update [branch]` |
|---|---|---|
| 起点 | 已安装的管理器脚本 | 完整生命周期更新程序 |
| 来源 | 请求分支的 canonical raw 文件 | 所选分支的 `update.sh` workflow |
| 主要结果 | 管理器 self-update，然后更新 Xray-core | 管理器脚本、数据、订阅集成和服务刷新，具体以 workflow 实现为准 |
| 分支选择 | 必须显式提供分支 | 无参数时显示 `.current_branch` 后交互选择；有参数时使用该分支 |

桌面 GUI 的 Server Settings 调用 `xrayebator update <branch>`，不会调用完整的 `xrayebator-update` workflow。

## HAPP 预配路径

`quickstart --email <邮箱>` 是宽泛的迁移路径：执行新部署所需的设置，在 `8443` 配置 IP-TLS 订阅
endpoint 及其证书，然后创建或复用受管理的 HAPP 配置档。新建的标准配置档使用 `schema_version: 3`
和 7 条线路，包括 `xhttp-legacy` 与 `xhttp-pq`。HAPP 订阅会下发全部七条线路——包括 PQ 线路；
base64/v2ray 体（v2rayNG/v2rayN）会丢弃 PQ：没有 ML-KEM 的客户端用不了它，所以那里是六条。该非交互
路径中的迁移调用是 best-effort，部署后请检查标记、配置档 JSON 与服务状态。

`quickstart --without-email` 执行与带邮箱形式相同的宽泛设置和 endpoint 配置，但以
`--register-unsafely-without-email` 注册 ACME 账户；无法收到 Certbot 续期通知，也没有邮箱恢复。

若 Let's Encrypt 无法对 IP 执行 http-01 验证——部署日志中 challenge 抓取报
`Connection reset by peer`，通常是服务商对境外来源过滤 80 端口——quickstart 不会失败，而是降级为
`http_tls` 模式。订阅处理器保持仅回环访问：**完全不存在公共订阅 URL**——GUI 通过 SSH 从服务器
本机的 `http://127.0.0.1:8080/sub/<token>` 加载密钥；并为后续后端生成自签证书，结果 JSON 携带
`degraded:true`、`tls_mode:"http_tls"` 与 Certbot 原因。服务器以「配置不完整」并带降级标记保存；
80 端口上的 ACME challenge location 保持原位——解除封锁后重新运行 quickstart 即签发 LE 证书并把
订阅切回 HTTPS（该路径幂等）。

`inspect --json` 是 GUI 的只读导入探测：报告本机是否为 Xrayebator 安装、Xray/配置档/服务标记和
已保存的订阅元数据；不运行迁移、不创建配置档、不修改配置、不重启服务、不编辑防火墙规则。

`happ-setup` 是已有安装的精简路径：只运行关键迁移、恢复订阅服务并确保存在多线路配置档；它不能
替代初次 endpoint 配置。若缺少 `.subscription_domain` 或 `.subscription_port`，它会先验证公共
TLS endpoint 再写入标记，拒绝凭空生成。已有标记会被复用而不一定重新验证，因此陈旧的已保存标记
仍需要运维人员核验或重新运行相应的设置路径。

该辅助程序可能复用满足七条活线路最低要求的现有配置档，未必包含全部标准标签或当前 schema。请检查
实际 JSON；迁移不会向现有配置档补建缺失线路。当缺少 `xhttp-legacy`、`xhttp-pq` 或预期的七线路
形态时，请使用菜单或 `quickstart` 重新配置受管理的 HAPP 配置档。

## 订阅格式

一个令牌可以返回四种不同的订阅体：不需要为每个客户端单独建订阅，格式在请求时决定。

| 格式 | 适用客户端 | 如何选择 |
|---|---|---|
| HAPP | HAPP（以及任何未知客户端） | 不带参数，或 `?target=happ` |
| v2ray/base64 | v2rayNG、v2rayN、Shadowrocket | `?target=v2ray`（同义 `base64`），或 User-Agent `v2rayNG`/`v2rayN` |
| Clash/mihomo YAML | mihomo、Clash Verge、Stash、FlClash | `?target=clash`（同义 `mihomo`），或 User-Agent `mihomo`/`clash`/`stash`/`flclash` |
| sing-box JSON | sing-box、Hiddify、NekoBox、Karing | `?target=singbox`（同义 `sing-box`），或这些客户端的 User-Agent |

各订阅体都由配置档的同一批链接生成，因此线路组成与 Reality 参数在所有格式中一致：

- `tcp`、`tcp-utls`、`tcp-xudp` → TCP + `flow: xtls-rprx-vision`（XUDP 还带
  `packet-encoding: xudp`）、`client-fingerprint`、`reality-opts`（public-key/short-id）；
- `tcp-mux` → 不带 flow 的普通 TCP：mux 由客户端发起，服务端不依赖它；
- gRPC → `grpc-opts.grpc-service-name`（Clash）与 `transport.type=grpc`（sing-box）；
- Hysteria 2 —— 后端已安装、配置档持有授权且注册表中 `sub_body` 打开时（auth 字符串完整下发；
  自签证书时带 `skip-cert-verify: true`）；
- `subscription-userinfo`（用量、限额、有效期）在所有格式中都会返回：v2rayNG、HAPP、
  Clash UI（Clash Verge、Mihomo Party）以及 sing-box 客户端（Hiddify、Karing）都能识别它。

这两种格式里没有什么，以及为什么：

- **PQ 线路（VLESS Encryption，`mlkem768x25519plus`）** —— mihomo 与 sing-box 都不支持；线路会被
  跳过，原因作为注释写入 YAML（`# skipped: …`）；
- **xhttp** —— sing-box 根本没有这种传输方式；在 Clash 中需要显式开启 `?xhttp=1`
  （要求 mihomo ≥ 1.19：旧版本遇到未知 `network` 会导致整个配置加载失败，因此默认跳过该线路）。

```bash
# 配置档订阅 URL 的全部格式——令牌是同一个
sudo xrayebator profiles | jq -r '.[] | [.name, .subscription_url, .subscription_url_clash, .subscription_url_singbox] | @tsv'
curl -s "$(sudo xrayebator profiles | jq -r '.[0].subscription_url_clash')" | head -20
```

如果没有显式指定格式且 User-Agent 未知，响应仍然是 HAPP 订阅体：已经发给客户端的链接行为不变。
现有安装通过迁移 `subhttp_formats_2026` 获得新格式，它在首次进入菜单时重新生成订阅处理器。

## 桌面图形界面

活跃的 Electron 桌面应用（`src/`）是通过 SSH 调用 CLI 的前端，不是终端菜单的完整替代品。它从不直接修改
`config.json`；运行时的 Bash 变更使用 `backup_config`、`safe_jq_write` 与 `safe_restart_xray`，而安装与项目更新
有各自的校验和回滚路径。

| 页面 | 用途 |
|---|---|
| Dashboard | 服务器卡片、连通性检查、打开/设置/删除、语言切换 |
| 添加服务器 | 通过 SSH 完整部署，带步骤进度：`os check → upload → install → binary → quickstart` |
| 服务器密钥 | 刷新订阅、复制链接、显示 `vless://` 链接与二维码；多协议后端密钥（Hysteria 2 链接、AmneziaWG 客户端配置，文本+二维码） |
| 服务器设置 | 使用 SSH 密码或私钥，并选择直接 root 或 sudo：列出/创建/删除配置、`fp-change`、`sni-change`、`port-change`，多协议后端面板（安装/卸载、按配置档密钥、订阅开关、AWG 3.1 切换），以及更新/卸载服务器 |

界面语言（Русский / English / 简体中文）在 Dashboard 页眉切换，并保存在 `localStorage` 的
`xrayebator-language` 键中。构建与运行：

```bash
npm install
npm run dev          # Electron + Vite 开发模式
npm run build        # 编译 renderer 与 main process
npm test             # Vitest 单元测试
npm run typecheck    # TypeScript 检查
```

## 分流路由（Bypass）

分流路由让选中的域名绕过隧道：匹配的流量直连（direct），其余流量继续走 VPN。
`domain -> direct` 规则位于兜底规则之上，因此在启用级联时仍然生效。

默认组合包中的分组：

| 分组 | 内容 |
|---|---|
| `steam` | Steam：CDN、聊天、社区 |
| `banks` | 俄罗斯银行与支付 |
| `marketplaces` | 俄罗斯电商与零售 |
| `streaming` | 俄罗斯流媒体与媒体 |
| `yandex` | Yandex 生态 |
| `vk` | VKontakte |
| `mailru` | VK Group 与 Mail.ru |

菜单是交互式的：方向键移动光标，空格切换分组，回车应用。

## 多协议后端

除 Xray Reality 外，同一台 VPS 还可以运行由同一 CLI/菜单管理的其他传输。所有后端状态位于
中性根目录（不触碰 `/usr/local/etc/xray/`）：

```text
/usr/local/etc/xrayebator/
├── backends.json                 # 注册表：各后端的 installed/version/port/开关（644，无机密）
└── backends/
    ├── hysteria/                 # server.yaml、证书、占位凭据
    └── awg/                      # awg0.conf、server-params.json（0600）
```

每个配置档的后端凭据保存在配置档 JSON 自身（`.backends.hysteria2`、`.backends.awg`）——配置档
是唯一事实来源，后端服务端配置始终由配置档重新生成。配置档生命周期事件（创建/删除/吊销/过期/
恢复）会自动传播到每个已安装的后端：吊销会轮换 Hysteria 密码与 AWG peer 密钥；过期会从两个
服务端配置中移除授权；续期则恢复两者。

### Hysteria 2（高速 UDP）

`hysteria2-install` 从官方 `HyNetworks/hysteria` release 下载二进制（SHA-256 校验），创建
`hysteria` 服务账户与独立 systemd 单元，默认监听 UDP 443（与 TCP 443 的 Reality 入站并存）。
TLS 自适应：订阅 endpoint 已有 Let's Encrypt 证书时直接复用（客户端 `insecure=0`），否则生成
自签证书（`insecure=1`）。尚无配置档授权时，auth 映射携带 `_xrayebator_placeholder` 用户——
Hysteria 拒绝空的 userpass 映射。客户端链接形如
`hysteria2://user:pass@host:port/?sni=…&insecure=0|1#name`，会追加到两个订阅主体（HAPP 与通用）；
注册表标志 `sub_body` 是客户端解析器出问题时的总开关。

### AmneziaWG（系统级 VPN，默认 3.1）

`awg-install` 通过 DKMS 编译内核模块（首选 `amnezia/ppa` PPA；回退为源码编译，内核 ≥ 5.6 需要
完整 `linux-source`），并通过 `awg-quick@awg0` 拉起 `awg0` 接口：随机高位 UDP 端口、网段
`10.8.1.0/24`、`ip_forward` 与默认路由接口上的 MASQUERADE。DKMS 需要内核头文件：安装器会自行安装；
若运行中的内核比仓库更旧、其头文件已不存在，则针对最新可用内核编译模块、同时安装其镜像，并返回
`reboot_required: true`；重启后再次执行该命令即可完成配置。junk 参数与 Amnezia 默认值一致——
这是所有官方 AmneziaVPN 客户端（手机与桌面）都能可靠应用的方言：`Jc` 5、`Jmin` 10、`Jmax` 50、
`H1`–`H4` = 1..4（WireGuard 魔数）、`S1`/`S2` 随机 12..150、`S3`/`S4` 随机 12..64
（均互不相同，`S1+56 ≠ S2`）。每个配置档 peer 获得密钥对、预共享密钥与首个空闲地址；客户端 `.conf`（菜单项 12 或
`awg-conf --name N`）携带全隧道 `AllowedIPs` 与服务端 junk 参数，开头带有自述性头部：该配置档
通过 AmneziaVPN/AmneziaWG 运行，而非 V2Ray 客户端（HAPP）。桌面 GUI 中，相同的密钥通过
Server Settings 的「密钥」按钮按配置档交付：Hysteria 2 链接与 AWG `.conf` 以文本+二维码呈现，
并支持一键签发授权。「QR · AmneziaVPN」二维码以应用原生 `vpn://` 形态携带配置（`amnezia-awg2`
容器、容器级服务器 junk 字段、`protocol_version`、压缩 payload）——直接把裸 `.conf` 粘进
AmneziaVPN 无法完整到达其隧道，因此该应用推荐使用此码；普通二维码保留给独立版 AmneziaWG
客户端。peer 变更会带回滚地重启接口
——所有 peer 的隧道会短暂中断；授权与吊销是低频操作，第一阶段可接受。

### AWG 2.0 与 3.x 的差异——以及 3.1 为何对 DPI/ТСПУ 更重要

按上游协议的划分，AmneziaWG 参数分为两组：

| 服务端与客户端必须逐字节一致 | 各端本地设置 |
|---|---|
| `S1`–`S4`、`H1`–`H4` | `PersistentKeepalive`（建议 22–30） |
| 3.0：`HeaderProtectionKey` | 3.0：`ContentPaddingAddition`、`Rekey*`、`Reject*`、`Keepalive*`、`MaxHandshakeAttempts`（整数或 `"a-b"` 区间） |
| 3.1：`RandomTrailers` | 3.1：`DisableCookies` |

Xrayebator 实现了 AWG 3.1 特性集：junk 参数加 `S1`–`S4`（≥ 12）、随机生成的 `HeaderProtectionKey`
（服务器与每个客户端 `.conf` 共享），以及 `RandomTrailers = on`。`DisableCookies` 可用但默认关闭
（代价是失去内建的防放大防御）。新安装直接获得 3.1；3.1 阶段之前的安装可通过菜单项 12 →
「Режим AWG 3.1」或 `awg-31 --on|--off` 补齐缺失密钥、切换配置格式并重新生成接口。迁移警示依然
成立：3.1 键位于「必须一致」组，切换后**所有先前发出的客户端 `.conf` 必须重新下载**，且客户端
需要 AmneziaVPN ≥ 5.0.1.5——旧版本会直接拒绝导入。用 `awg show` 验证：没有 `latest handshake`
说明「必须一致」组不一致；有握手无流量则去查 `awg-quick`/路由/防火墙。

### HAPP 客户端路由配置

订阅端点通过响应头 `routing:` 向 HAPP 下发客户端路由配置。托管的默认配置 `xrayebator-default`
设置了 `GlobalProxy: "true"`，因此除私有 IPv4 段之外的所有目标都会走隧道。

这与[分流路由](#分流路由bypass)不是同一个开关。分流路由改变的是**服务端**把请求发往何处；客户端仍然会把它
送进隧道，目标站点看到的依旧是 VPS 的地址。在没有级联的节点上，兜底 outbound 本来就是 `direct`，
所以分流路由无法改变俄罗斯站点看到的结果。只有客户端配置才能让本国流量不进入隧道。

配置通过响应头下发给客户端，因此较大的 `DirectSites` 列表可能超出 nginx 默认的 4k 代理缓冲区。生成的订阅
nginx 配置已调高该值（`proxy_buffer_size 32k`），域名模式的 `location /sub/` 与 IP 模式（quickstart，
`location /`）均已覆盖；如果订阅前面还有你自己的反向代理，也需要在那里
调高 `proxy_buffer_size`，否则 nginx 会返回 502 并在日志中记录 `upstream sent too big header`。

### 从菜单生成

`HAPP 订阅 → 7) 客户端路由` 会写入一份现成的分流配置，其内容取自服务端分流路由使用的同一批域名集合。
`GlobalProxy` 保持为 `"true"`，未知目标仍走隧道，而俄罗斯相关集合与 `geoip:ru` 会移入 `DirectSites`
和 `DirectIp`。原有的覆盖文件会备份在同一目录，删除覆盖文件即可恢复托管的默认配置。配置使用占位符
（`{{GEOIP_URL}}`、`{{GEOSITE_URL}}`、`{{LAST_UPDATED}}`），在请求时按订阅者解析——共享文件中
不包含任何 token。

### 覆盖文件

| 变量 | 默认值 | 含义 |
|---|---|---|
| `HAPP_ROUTING_ENABLED` | `true` | 设为 `false` 则不再下发 `routing:` 响应头 |
| `HAPP_ROUTING_JSON_FILE` | `/usr/local/etc/xray/.happ_routing.json` | 运维方的覆盖文件 |

如果覆盖文件存在并通过 HAPP 结构校验，它会对所有订阅者取代托管的默认配置。格式错误的 JSON 会被忽略
并回退到默认配置，而不会下发给客户端。无需重启 `xrayebator-sub.service`：该文件在每次请求时读取。

判定是按目标逐个进行的。`GlobalProxy: "false"` 时默认行为是 `direct`，只有 `ProxySites` 和
`ProxyIp` 走隧道；`GlobalProxy: "true"` 则相反，`DirectSites` 和 `DirectIp` 成为例外。

### 占位符

覆盖文件在每次请求时读取，因此可以把三个值交给服务端填充：

| 占位符 | 替换为 |
|---|---|
| `{{GEOIP_URL}}` | 当前订阅者的 `<基础地址>/sub/<token>/geoip.dat` |
| `{{GEOSITE_URL}}` | 当前订阅者的 `<基础地址>/sub/<token>/geosite.dat` |
| `{{LAST_UPDATED}}` | `xrayebator` 与两个 geo 数据库中最新的修改时间 |

替换在结构校验之前进行，因此未被解析的占位符会无法通过 `https://` 校验，客户端将收到托管的默认配置，
而不是一份损坏的配置。`{{LAST_UPDATED}}` 还省去了修改 geo 数据库后手动递增该值的麻烦。

三个容易出错的地方：

- **Telegram 按 IP 地址通信，而不是域名。** 域名规则匹配不到它。请从
  <https://core.telegram.org/resources/cidr.txt> 获取网段，不要凭记忆填写：该列表会变化，遗漏一个
  网段会悄悄拖慢媒体下载，而聊天看起来仍然正常。
- **`LastUpdated` 必须递增。** 只有当该值大于已保存的值时，HAPP 才会重新导入配置。
- **geo 数据库必须能被客户端访问。** 托管的默认配置指向 `/sub/<token>/geoip.dat`，该路径与具体订阅者
  绑定。上面的占位符解决了这个问题；否则请把数据库放在任何客户端都能下载的位置。
- **数据库 URL 里的国家可能标错。** 各家的 ASN 地理标注并不一致：ipinfo.io 与 ipwho.is/ip-api 会把
  同一网段划到不同国家（例如同一服务商的网段：芬兰 vs 德国/法兰克福）。托管的 HAPP 配置让客户端
  通过同一订阅的 `{{GEOIP_URL}}`/`{{GEOSITE_URL}}` 下载 geo 数据库，因此在 http_tls 回退（公共订阅
  不可用）时，没有预载数据库的客户端无法下载，HAPP 会显示「无数据」。解决方法：手工修正
  `/usr/local/etc/xray/.server_country`（`代码|国家|城市`）并通过 SSH 导入密钥，或恢复公共订阅。

客户端下载新的 geo 数据库期间，先前的配置继续生效，因此下载失败只会保持路由不变，而不会使其损坏。

### 一个密钥——多少台设备？

VLESS、Hysteria 2 与 AmneziaWG 的多设备语义不同：

- **VLESS（订阅）**——订阅发放配置档的 UUID，而 UUID 并非独占：任意数量的设备都可以在 HAPP 中
  拉取同一订阅并同时连接，各自按线路建立自己的 Reality 隧道。线路是传输方式，不是设备槽位。
- **Hysteria 2**——按连接认证（`userpass`），服务器不会把凭据锁定到单一会话：**一条
  `hysteria2://` 链接可供不限数量的设备同时使用**，每台设备拥有独立的 QUIC 会话。它们只共享
  服务器带宽。
- **AmneziaWG**——cryptokey 路由将 peer 绑定到其密钥对，接口上每个 peer 只保留一个 endpoint
  （最后认证者胜出）。**一个密钥 = 一台设备才可靠。** 两台设备用同一 `.conf` 会争抢 endpoint
  并轮流重连；同一 NAT 后勉强能用，跨网络会散架。第二台设备需要自己的配置档/密钥——它会得到
  自己的 peer 与 `10.8.1.x` 地址。
- **nginx** 只在 8443 上服务订阅端点（密钥交付）。Hysteria（UDP 443）与 AmneziaWG（各自 UDP
  端口）完全绕过 nginx，后端之间也没有任何负载均衡——它们是独立端口上的独立服务；每台设备只是
  向所用协议添加自己的会话。

## 配置档流量统计与限额

Xray 按客户端统计流量（客户端的 `email` = 配置档名称），而管理器把计数器转换为按配置档的用量：

- 全新安装时，`install.sh` 会向 `config.json` 加入 `127.0.0.1:10085` 上的 `dokodemo-door` api 入站、
  `policy.system.statsInboundUplink/Downlink`、级别 `0` 的 `statsUserUplink/Downlink` 以及第一条
  `api → api` 路由规则，因此安装完成后统计立即生效。级别标志是必需的：Xray 只依据它们注册
  `user>>>名称>>>traffic>>>uplink` 计数器（`policy.system.statsInbound*` 给出的是入站统计，而不是
  按用户的统计），在旧配置上由迁移 `traffic_stats_2026` 在首次进入菜单时补齐。已经执行过该迁移早期
  版本的服务器（其标记已存在，而标志并未写入）由单独的幂等迁移 `traffic_user_stats_2026` 修复——
  它在下次进入菜单时运行；
- `xrayebator-traffic.timer` 每 5 分钟执行 `xrayebator traffic-check`：读取 Stats API 计数器
  （`xray api statsquery`），扣除上一次快照（`.traffic.last`）后把用量累加进配置档（`.traffic.used`）
  ——重启 Xray 不会「吞掉」已经计入的流量；
- 限额存放在配置档中（`.traffic.limit`，字节），`none` 表示不限量。限额耗尽时客户端会被从入站移除
  （快照保存在 `.traffic_clients`），配置档获得 `.traffic_disabled: true`，订阅返回 `410 Gone`。
  提高或取消限额会恢复同一个客户端，因此设备无需重新导入订阅；
- 订阅中的 `subscription-userinfo` 返回真实的 `download`（累计用量）与 `total`（限额），
  因此支持 userinfo 的客户端会自行显示剩余量；
- 统计的是配置档 Xray 线路的流量：Hysteria 2 与 AmneziaWG 各自单独统计（或不统计）自己的流量，
  不计入配置档限额——带 Hysteria 2 授权的配置档在客户端走 UDP 后端时可能超出限额；
- 有效期（`expire`）与流量限额相互独立：只要另一项限制仍然生效，取消其中一项就不会恢复客户端。

```bash
sudo xrayebator profile-limit --name 名称 --limit 1.5GB   # 设置限额
sudo xrayebator profile-limit --name 名称 --reset         # 重置计数器
sudo xrayebator profile-limit --name 名称 --limit none    # 取消限额
sudo xrayebator profiles | jq '.[] | {name, traffic_used, traffic_limit, traffic_disabled}'
```

GUI 的配置档卡片上会显示「已用 / 限额」标签（达到 80% 变黄，耗尽变红），「限额」对话框可设置预设值、
自定义数值、重置计数器以及取消限额。限额管理只在统计真正启用的地方显示：`profiles` 仅当 api 入站与
级别 `0` 的 user-level 标志都存在时才返回 `traffic_supported: true`，否则（旧服务器，或在更新后
迁移尚未执行的服务器上）GUI 会如实隐藏该能力。

## 监控与 Telegram 告警

监控是可选的附加层：`xrayebator-monitor.timer` 每 15 分钟执行 `xrayebator monitor-check`，
只在状态发生变化时写入 Telegram（同一事件的重复提醒每天最多一次，恢复则单独发一条消息）。

| 监控对象 | 事件 |
|---|---|
| `xray.service`、`xrayebator-sub.service` 与 `nginx.service`（若已启用） | 服务未运行 / 已恢复运行 |
| Hysteria 2（`hysteria-server.service`）与 AWG 接口（`awg show awg0`） | 只针对已安装的后端（依据注册表） |
| 配置档有效期 | 未来 3 天内到期；已因到期被停用 |
| 流量限额 | 因限额耗尽而被停用的配置档 |
| 订阅 | 回环处理器无响应（`:8080/sub/<token>`）；模式降级为 `http_tls`/`local_only` —— Let's Encrypt 未能验证 http-01，订阅没有 HTTPS |
| SNI | 每天一次对配置档实际使用的 SNI 执行 `probe-test`：完全或部分不可达 |
| 服务器重启 | 基于 `boot_id` 的边沿触发：重启后发送消息（若上一条未投递则重发） |

配置可通过菜单（`14`）或 CLI 完成。机器人令牌由 `@BotFather` 发放，`chat_id` 来自 `@userinfobot`
（群组的 chat_id 为负数）：

```bash
# 令牌不进入命令行（本机任何用户都能在 /proc 中读到）：
printf 'token=%s\n' "$TG_TOKEN" | sudo xrayebator alerts-setup --secret-stdin \
  --chat-id -1001234567890
# 兼容写法，但会出现在 `ps` 中：
sudo xrayebator alerts-setup --token 123456:AA... --chat-id -1001234567890
sudo xrayebator alerts-status                # 定时器、上次检查、事件、SNI
sudo xrayebator alerts-test                  # 测试消息
sudo xrayebator alerts-disable               # 暂停而不丢失配置
sudo xrayebator monitor-check --force-sni    # 立即执行一次检查与 SNI 探测
```

相关文件：`/usr/local/etc/xrayebator/alerts.json`（0600 —— 机器人令牌与 chat_id）和
`monitor-state.json`（去重状态：事件、`boot_id`、最近一次 SNI 探测结果）。令牌从不会打印到 CLI
stdout。如果 Telegram 不可达，事件状态不会被记录——发送会在下一个周期重试，而 SNI 探测不会随之
重跑（其结果已保存在状态中）。阈值由单元的环境变量配置：`ALERTS_REMIND_SEC`（提醒间隔，86400）、
`ALERTS_EXPIRE_WARN_SEC`（「即将到期」时间范围，259200）、`ALERTS_SNI_INTERVAL_SEC`（86400）、
`ALERTS_SNI_TIMEOUT`（单个 SNI 8 秒）。

## PQ：任意传输上的 VLESS Encryption

`mlkem768x25519plus` 是 VLESS 的后量子层：在 Reality/XHTTP 之上再加一层应用级密钥，即使外层 TLS
有朝一日被攻破，流量依然受保护（「现在记录、以后解密」）。过去它只属于 `xhttp-pq` 线路；现在 PQ 是
任意传输的属性。

```bash
sudo xrayebator profile-pq --name 名称                      # tcp + Vision，独立端口
sudo xrayebator profile-pq --name 名称 --transport grpc     # grpc
sudo xrayebator profiles | jq '.[] | select(.name == "名称") | .routes'
```

服务器上：取一个空闲端口，为所需传输创建独立入站，把它的 `settings.decryption` 切换为
`/usr/local/etc/xray/.vless_decryption` 中的密钥（密钥在服务器范围内共用），并向配置档添加一条
`<transport>-pq` 线路，带 `pq_enabled: true`。独立入站是必需的：`decryption` 是入站级属性，
PQ 端口不能与普通线路共用客户端。

后果：

- 客户端需要 ML-KEM（HAPP 或 Xray 25.6+）——旧客户端连接不上 PQ 端口；
- 在 v2rayNG/base64 订阅中 PQ 线路**被隐藏**，在 HAPP 订阅中可见，而在 Clash/mihomo 与
  sing-box 中会被跳过并在 YAML 中给出说明；
- 配置档的普通线路仍是 `encryption=none`，在所有客户端上都能工作——PQ 是并列添加，而不是
  取代；
- 密钥由迁移 `mlkem_keys` 生成（Xray-core 25.9.5+）；没有密钥时 `profile-pq` 会返回带提示的
  JSON 错误；
- 代价是零点几毫秒的 CPU 和配置中几 KB 的体积；对普通线路没有影响。

部署时 PQ 通过 `quickstart --pq` 标志（默认关闭）和 GUI 向导中的「PQ 线路」开关添加；在服务器设置
中，配置档旁的「PQ」按钮调用同一条命令并显示现成的链接。如果服务器上没有 ML-KEM 密钥，部署不会
失败：配置档只是没有 PQ，而 JSON 携带 `pq_route:false`。

## DNS-01：无需 80 端口的证书与订阅域名

常规订阅模式（`ip_tls`、`domain_tls`）通过 http-01 获取 Let's Encrypt 证书，也就是需要一个对外
可达的 80 端口。部分服务商会过滤该端口——此时订阅会降级为 `http_tls`（没有证书的 HTTP）。DNS-01
通过 TXT 记录验证域名归属，因此完全不需要 80 端口，订阅运行在自己的域名上：
`https://sub.example.com/sub/<token>`。

```bash
# Cloudflare：具有该区域 DNS:Edit 权限的 API token。令牌以 0600 文件（或 stdin）
# 传入，而不是作为参数：签发要持续数十秒，而进程参数对本机所有用户可读（见 security.md）。
sudo install -m 600 /dev/null /root/.cf
printf 'token=%s\n' "$CF_TOKEN" | sudo tee /root/.cf >/dev/null
sudo xrayebator dns01-setup --domain sub.example.com --provider cloudflare \
  --secret-file /root/.cf --email admin@example.com

# Route53：具有 Route53:ChangeResourceRecordSets 权限的密钥
printf 'aws_access_key_id=%s\naws_secret_access_key=%s\n' "$AWS_KEY" "$AWS_SECRET" \
  | sudo xrayebator dns01-setup --domain sub.example.com --provider route53 \
      --secret-stdin --without-email

sudo xrayebator dns01-status   # 提供商、域名、端口、证书有效期、deploy-hook
```

该命令做了什么：

1. 安装 `certbot` 与该提供商的插件（`python3-certbot-dns-cloudflare` 或
   `python3-certbot-dns-route53`）；
2. 写入 `0600` root 的凭据文件——`/etc/letsencrypt/xrayebator-dns01-cloudflare.ini`
   （`dns_cloudflare_api_token = …`）或 `xrayebator-dns01-aws.ini`（`[default]` 配置节，
   通过 `AWS_SHARED_CREDENTIALS_FILE` 传给 certbot）；
3. 以 `certbot certonly --dns-cloudflare|--dns-route53 -d <域名>` 签发证书，并带
   `--deploy-hook "systemctl reload nginx"`（续期由标准的 `certbot.timer` 完成，证书重新签发不会
   中断订阅）；
4. 写入**只含 TLS server 的 nginx vhost**（既没有 `listen 80`，也没有 ACME location——该模式下
   它们并不需要），在 UFW 中只开放订阅的公共端口（默认 `443`）；
5. 把订阅标记切换为 `domain_tls`，因此 `_subscription_base_url` 与 GUI 都会返回 `https://<域名>`。

要求与注意事项：

- 域名必须已委派，且其 A/AAAA 记录指向本 VPS（不执行 DNS 检查：split-DNS 与被代理的区域会产生
  误判）；
- 不提供邮箱时，证书以 `--register-unsafely-without-email` 签发——无法收到续期通知，也无法通过
  邮箱恢复账户（与 `quickstart` 相同）；
- 凭据文件由 `xrayebator-uninstall` 删除；证书则依据 root 拥有的 `.certbot_owned` 清单处理，不会
  触碰他人的域名；
- 切换到 DNS-01 不会使已签发的链接失效：改变的只是订阅的基础 URL。

### DNS-01 作为部署回退

`quickstart` 按「现有证书 → 针对 IP 的 http-01 → DNS-01 → `http_tls`」这条链依次尝试获取证书。
DNS-01 用与 `dns01-setup` 相同的数据启用，只是加上 `--dns01-` 前缀：

```bash
sudo xrayebator quickstart --email admin@example.com --pq \
  --dns01-domain sub.example.com --dns01-provider cloudflare --dns01-token CF_API_TOKEN
```

如果 http-01 不通过（服务商过滤 80 端口），但 DNS-01 签发了证书，模式会变为 `domain_tls`：
`_dns01_install` 自己渲染只含一个 TLS server 的 vhost，因此 quickstart 不会用 IP 模板重新渲染
nginx，也不会用 IP 覆盖订阅标记（否则 GUI 会拿到一个失效的 `https://<ip>:8443`）。续期是标准的
`certbot.timer` 加 deploy-hook；shortlived 证书的 IP 定时器只在 `ip_tls` 下安装。如果 DNS-01 也
没成功，部署会如实回退到 `http_tls` 并带 `degraded:true`——此时可以稍后用 `repair-dns01` 命令或
服务器设置中的「用 DNS-01 修复」按钮修复订阅。

## 级联与上游节点

`--without-pq` 的范围取决于命令。`quickstart --without-pq` 表示不向受管理的多线路配置档添加额外 PQ 线路。`profile-create --transport xhttp --without-pq` 则以 `encryption=none` 创建基础 XHTTP 配置档。

级联是服务端的出站与路由模式，而不是新的客户端配置档。客户端仍然连接当前 VPS：

```text
客户端 → 当前 VPS → 境外 VLESS Reality 上游 → 互联网
```

目标网站看到的是**境外**节点，而不是入口地址。这正是它的意义：客户端连接的地址不会出现在对端，
因此能承受那种"上报地址"从而烧掉普通 VPN 的情况。级联**不能**做到的是让入口本身不可被封：如果
入口被烧，链接仍须更换。它把昂贵的部分（入口与已签发的链接）与廉价的部分（可单独更换的出口）分开。

WARP 与级联解决同一问题且**互斥**：两者都会重写 `network=tcp,udp` 兜底规则，启用其一会替换另一个。
每台服务器只应选择其中一种。

### CLI

```bash
sudo xrayebator cascade status                                 # JSON：configured / enabled / upstream
sudo xrayebator cascade upstream --uri 'vless://…'             # 设置境外出口
sudo xrayebator cascade upstream --file /root/upstream.json    # 或使用已准备的 JSON
sudo xrayebator cascade on                                     # 兜底规则 → cascade-upstream
sudo xrayebator cascade off                                    # 兜底规则 → direct
```

参数保存在 `/usr/local/etc/xray/upstreams/cascade.json`（`0600`）。`cascade upstream` 失败时不会
触碰原有节点：候选配置在替换文件前先经校验；若级联已启用，新上游在事务备份下应用，失败则回滚。
`cascade off` 把兜底规则改回 `direct`，并移除两个级联出站及其规则。

支持两种上游类型：VLESS Reality over TCP（含 Vision 与 XUDP）以及 XHTTP。菜单可以直接接受现成的
`vless://` 链接并自动迁移与传输相关的参数；手工输入时需要 `address`、`port`、`uuid`、
`publicKey`、`shortId`、SNI 和指纹。如果级联已经启用，更换上游会重建出站与路由并重启 Xray，
无需先关闭再开启。

### 桌面

「安全与 TLS」面板中 WARP 卡片旁新增级联卡片：状态、上游地址、传输与 SNI，以及启用与刷新。
两张卡片在变更后互相重读状态，因为两种模式不能同时生效。注册上游节点仍在终端进行——那是一次性
步骤且涉及 VLESS 链接，卡片中给出了现成命令。

第 `10` 项配置的是另一侧：把当前 VPS 变成境外节点，供另一台服务器的级联连入。
## WARP 作为出口地址

级联需要第二台服务器。更省事的方式是让用户流量经 Cloudflare WARP 出去：对端看到的是 Cloudflare
地址，客户端连接的地址不会出现在另一侧，也不需要额外租用任何东西。这是"入口与出口必须不同"规则中
出口的一半。同一主机商的第二个 IP 通常更差：它大多落在同一子网，会与第一个一起被封。

```bash
sudo xrayebator warp-setup              # 注册 WARP 设备，密钥 0600
sudo xrayebator warp-mode games-direct  # 游戏直连，其余走 WARP
sudo xrayebator warp-status             # JSON：configured / mode / applied
```

`warp-setup` 幂等（`{"ok":true,"already":true}`），`--force` 会重新注册设备。状态保存在
`/usr/local/etc/xrayebator/warp/`：`warp.json` 为 `0600` root（私钥、对端公钥、分配到的地址、
`reserved`），`mode` 保存当前模式。`wgcf` 按需安装。

三种模式（`warp-mode`）：

| 模式 | 行为 | 适用 |
|---|---|---|
| `all` | catch-all 全部走 WARP | 入口与出口最大程度分离，代价是延迟 |
| `games-direct` | `geosite:category-games` 直连，其余走 WARP | 游戏：额外延迟与 WARP 抖动不可接受 |
| `off` | catch-all 恢复为 `direct` | 回滚，或不需要分离出口时 |

`games-direct` 来自实测的取舍。在测试主机上，WARP 对非 Cloudflare 目标增加约 30-40 毫秒端到端
延迟；吞吐量视对端和时段为直连的 60-100%。更要紧的是 WARP 会间歇性不可达：连续多次请求可能失败
数十秒，然后自行恢复。对交互式游戏来说，这比增加的延迟更糟，因此游戏流量被有意排除在 WARP 之外，
而浏览和普通应用仍然经 Cloudflare 出口。

从服务器测量 WARP 时有两个陷阱，二者都会看起来像"WARP 坏了"，其实并非如此。
第一，WARP 给客户端的是双栈地址：`api.ipify.org` 只支持 IPv4，而 `ifconfig.me` 与
`icanhazip.com` 可能经由隧道的 IPv6（`2a09:bac5:…`）应答。在自身 IPv6 不可路由的主机上，仅
IPv4 的探测会超时，而 WARP 本身完全正常——因此先同时探测两族地址（`https://api.ipify.org`、
`https://ifconfig.me/ip`）再下结论。第二，`www.google.com` 在无 Cookie 时返回 `302`：只要不是
`000` 就视为可达，`302` 不是失败。真实主机验证：连续六次经 WARP 访问 `google.com` 均返回 200，
而同一循环中的 `api.ipify.org` 返回空，Cloudflare 的 trace 端点显示 `warp=on` 且地址为
`2a09:bac5:…`。
两点运维提醒。第一，`reserved`（注册返回的 `client_id` 中三个字节）是必需的：没有它 WARP 不会
应答；若 Cloudflare API 未返回 `client_id`，管理器会回退为 `[0,0,0]`，可用但可能不够稳定。
第二，WARP 是别人的基础设施：Cloudflare 能看到这些流量，服务免费但有速率限制，从已被大量使用的
地址注册可能被拒绝。它是对第二台节点的务实替代，而不是永久网关。

必须从服务器本身验证，而不只是看配置。`channel-test` 会通过配置档的线路启动真实客户端，因此它
看到的出口地址就是用户会得到的地址：

```bash
curl -s https://api.ipify.org                       # 服务器自身的出口
sudo xrayebator channel-test --name NAME --url https://api.ipify.org
```

应用 `warp-mode` 后，服务器自身出口与经线路的出口必须不同。若两者仍然相同，说明 catch-all 未更新
——检查 `warp-status` 的 `applied`。
## 自有域名与 self-steal 挡板

Self-steal 会在 `127.0.0.1:9444` 部署带有效证书的 nginx，Reality 入站则获得
`serverNames=[domain]` 与 `dest=127.0.0.1:9444`。对 XHTTP 还会同步更新 `xhttpSettings.host`。

需要一个 A 或 AAAA 记录指向该 VPS 的域名，以及用于 Let's Encrypt 的邮箱。菜单会安装
`nginx` 和 `certbot`，把站点配置写入 `/etc/nginx/sites-available/xrayebator-selfsteal`，
启用并重载 nginx，在 UFW 处于启用状态时开放并限流 `80/tcp`，再通过 webroot challenge 签发证书。

可用模板：`Simple web template`、`SNI template`、`Nothing SNI template`。

页面在不同服务器之间并不相同。固定挡板本身就是一种特征：主动探测只需把应答与已知文本比对，
而不同主机上的相同页面会指向同一个生成器。因此每次渲染都会从一组中性的服务用语中选取标题与副标题，
文档语言随机（`en`、`de` 或省略属性），并在 `<meta name="generator">` 中写入随机指纹。两台使用相同
模板的主机不应产生相同的页面。文本刻意保持普通——它们只是普通的服务页面。

如果 `443` 上没有入站，Xrayebator 会创建一个只用于回落、没有客户端的 Reality 入站
`inbound-443` —— 否则外部对 `https://domain/` 的 TLS 探测无法经 Xray 回落到挡板。

## XHTTP 调优

XHTTP 入站带有 `extra` 块，而且它很重要：缺少 padding、请求限制与 XMUX 时，Reality 之上的 XHTTP
流很容易被分类。管理器与 XMUX 迁移写入的块如下：

```json
{
  "xPaddingBytes": "100-1000",
  "noSSEHeader": true,
  "scMaxEachPostBytes": "1000000-2000000",
  "scMinPostsIntervalMs": "10-50",
  "scMaxBufferedPosts": 20,
  "scStreamUpServerSecs": "90-180",
  "xmux": {
    "maxConcurrency": "16-32",
    "hMaxRequestTimes": "600-900",
    "hMaxReusableSecs": "1800-3000",
    "hKeepAlivePeriod": 0
  }
}
```

显式设置 `scMaxBufferedPosts` 与 `scStreamUpServerSecs` 是因为内核默认值本身就构成可识别的时间特征——
较短的 stream-up 窗口很显眼。这里的 `xmux` 面向吞吐量；承载大量客户端的桥接节点可能更愿意降低
`maxConcurrency`，代价是单客户端速度。

关于 `cMaxLifetimeMs`：早先版本的管理器把它写入 `xmux`，但 Xray 内核中并没有这个字段——
`json:"cMaxLifetimeMs"` 在 26.11.9 的二进制中出现零次，而其他 XMUX 键各出现三次。由于 `extra` 按原始
消息解析，未知键会被静默忽略，所以配置一直有效，而该选项实际上没有作用。现已替换为内核确实理解的
`hMaxRequestTimes` 与 `hMaxReusableSecs`。

## 域名与 DNS

域名模式需要为 VPS 的 IPv4 创建 `A` 记录。只有在 IPv6 确实配置好且可达时才添加 `AAAA`。

如果域名托管在 Cloudflare，测试阶段用 `DNS only` 比 `Proxied` 更可靠：
certbot 需要通过 80 端口的 HTTP challenge 访问 VPS。

如果 `443` 已被 Xray 或其他服务占用，订阅会转到 `8443`，链接中会带上端口：
`https://domain:8443/sub/<token>`。

如何获得域名、如何把区域迁到 Cloudflare、如何签发最小权限的 DNS 令牌，见[建议](recommendations.md)；
该文档还列出了选择 VPS 的标准。
