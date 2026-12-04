import { SshClient, SshCredentials } from './ssh-client'
import { shellCommand } from './shell-command'
import { describeFailure, isUnknownCommandFailure, unknownCommandHint } from './cli-failure'
import { extractJson } from './profiles'
import type {
  AwgConfResult,
  BackendGrantResult,
  BackendSimpleResult,
  BackendStartResult,
  BackendStatusResult,
  BackendToggleResult,
  CascadeStatusResult,
  Hysteria2LinkResult,
  Hysteria2SubbodyResult,
  WarpMode,
  WarpModeResult,
  WarpStatusResult
} from '@shared/types'

/** Форма ответа `xrayebator cascade ...` до нормализации. */
interface CascadePayload {
  ok?: boolean
  configured?: boolean
  enabled?: boolean
  address?: string | null
  port?: number | null
  transport?: string | null
  sni?: string | null
  error?: string
}

/** Единая нормализация: оба метода каскада возвращают один и тот же тип. */
function toCascadeResult(payload: CascadePayload): CascadeStatusResult {
  return {
    ok: payload.ok === true,
    configured: payload.configured === true,
    enabled: payload.enabled === true,
    address: payload.address ?? null,
    port: payload.port ?? null,
    transport: payload.transport ?? null,
    sni: payload.sni ?? null,
    error: payload.error
  }
}

/**
 * Разбор вывода `xrayebator backend-status`. Реестр может быть пустым объектом
 * ({}) — тогда оба бэкенда считаются не установленными.
 */
export function parseBackendStatus(raw: string): BackendStatusResult {
  const payload = extractJson(raw) as {
    ok?: boolean
    backends?: Record<string, unknown>
    error?: string
  }
  const backends: BackendStatusResult['backends'] = {}
  for (const [type, value] of Object.entries(payload.backends ?? {})) {
    if (value && typeof value === 'object') {
      backends[type] = value as BackendStatusResult['backends'][string]
    }
  }
  return { ok: payload.ok === true, backends, error: payload.error }
}

/**
 * Разбор вывода `xrayebator awg-conf --name N`. Поле conf — полный текст
 * клиентского .conf (секреты уровня оператора: приватный ключ клиента,
 * preshared key, серверные junk-параметры и HeaderProtectionKey).
 */
export function parseAwgConf(raw: string): AwgConfResult {
  const payload = extractJson(raw) as {
    ok?: boolean
    name?: string
    conf?: string
    error?: string
  }
  return {
    ok: payload.ok === true,
    name: payload.name,
    conf: typeof payload.conf === 'string' ? payload.conf : undefined,
    error: payload.error
  }
}

/**
 * Менеджер опциональных бэкендов (Hysteria 2, AmneziaWG 3.1). Тонкий SSH-фронт
 * к JSON-командам xrayebator — GUI не знает про сервер больше, чем отдают эти
 * команды. Модель этапа 2: бэкенды живут одновременно, доступ транспорта
 * определяется грантами конкретного профиля.
 */
export class BackendManager {
  constructor(private readonly creds: SshCredentials) {}

  private async run(args: readonly string[]): Promise<string> {
    const client = new SshClient(this.creds)
    try {
      await client.connect()
      const command = shellCommand('xrayebator', args)
      const res = await client.exec(command, { elevated: true })
      if (res.code !== 0) {
        const reason = describeFailure(res)
        const hint = isUnknownCommandFailure(res) ? ` ${unknownCommandHint()}` : ''
        throw new Error(
          `xrayebator ${args[0] ?? ''} → код ${res.code}${reason ? `: ${reason}` : ''}.${hint}`
        )
      }
      return res.stdout
    } finally {
      client.close()
    }
  }

  /** Сводный статус реестра бэкендов (установлены/активны/порты/флаги). */
  async status(): Promise<BackendStatusResult> {
    try {
      return parseBackendStatus(await this.run(['backend-status']))
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { ok: false, backends: {}, error: message }
    }
  }

  /**
   * Выдать/обновить грант Hysteria 2 профилю. Серверный конфиг регенерируется
   * из всех профилей; выданным клиентам ничего перекачивать не нужно (их
   * credы остаются в силе, меняется только server.yaml).
   */
  async hysteria2Grant(name: string): Promise<BackendGrantResult> {
    try {
      const stdout = await this.run(['hysteria2-grant', '--name', name])
      const payload = extractJson(stdout) as { ok?: boolean; name?: string; error?: string }
      return { ok: payload.ok === true, name: payload.name, error: payload.error }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { ok: false, error: message }
    }
  }

  /**
   * Установка Hysteria 2 (длинная: загрузка бинарника ~23 МБ). grantAll —
   * выдать гранты всем существующим профилям (аналог --grant-all).
   */
  async hysteria2Install(grantAll: boolean): Promise<BackendSimpleResult> {
    try {
      const args = grantAll ? ['hysteria2-install', '--grant-all'] : ['hysteria2-install']
      const payload = extractJson(await this.run(args)) as {
        ok?: boolean
        already?: boolean
        error?: string
      }
      return { ok: payload.ok === true, already: payload.already === true, error: payload.error }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { ok: false, error: message }
    }
  }

  async hysteria2Uninstall(): Promise<BackendSimpleResult> {
    try {
      const payload = extractJson(await this.run(['hysteria2-uninstall'])) as {
        ok?: boolean
        already?: boolean
        error?: string
      }
      return { ok: payload.ok === true, already: payload.already === true, error: payload.error }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { ok: false, error: message }
    }
  }

  /** Установка AmneziaWG (может включать сборку kernel-модуля — минуты). */
  async awgInstall(grantAll: boolean): Promise<BackendSimpleResult> {
    try {
      const args = grantAll ? ['awg-install', '--grant-all'] : ['awg-install']
      const payload = extractJson(await this.run(args)) as {
        ok?: boolean
        already?: boolean
        error?: string
      }
      return { ok: payload.ok === true, already: payload.already === true, error: payload.error }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { ok: false, error: message }
    }
  }

  /**
   * Поднять бэкенд, который установлен, но не работает: юнит не активен после
   * перезагрузки (у AWG — не загрузился модуль ядра) или ручного down.
   * Только запуск: реестр не меняется, креды профилей не трогаются.
   */
  async start(type: 'hysteria2' | 'awg'): Promise<BackendStartResult> {
    try {
      const payload = extractJson(await this.run(['backend-start', '--type', type])) as {
        ok?: boolean
        type?: string
        state?: string
        already?: boolean
        error?: string
      }
      return {
        ok: payload.ok === true,
        type: payload.type,
        state: payload.state,
        already: payload.already === true,
        error: payload.error
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { ok: false, error: message }
    }
  }

  async awgUninstall(): Promise<BackendSimpleResult> {
    try {
      const payload = extractJson(await this.run(['awg-uninstall'])) as {
        ok?: boolean
        already?: boolean
        error?: string
      }
      return { ok: payload.ok === true, already: payload.already === true, error: payload.error }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { ok: false, error: message }
    }
  }

  /** Kill-switch hysteria2-строк в подписке (handler перечитывает реестр сам). */
  async hysteria2Subbody(on: boolean): Promise<Hysteria2SubbodyResult> {
    try {
      const stdout = await this.run(['hysteria2-subbody', on ? '--on' : '--off'])
      const payload = extractJson(stdout) as { ok?: boolean; sub_body?: boolean; error?: string }
      return { ok: payload.ok === true, sub_body: payload.sub_body, error: payload.error }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { ok: false, error: message }
    }
  }

  /** hysteria2:// ссылка профиля (нужны установленный бэкенд и грант). */
  async hysteria2Link(name: string): Promise<Hysteria2LinkResult> {
    try {
      const stdout = await this.run(['hysteria2-link', '--name', name])
      const payload = extractJson(stdout) as {
        ok?: boolean
        name?: string
        link?: string
        error?: string
      }
      return {
        ok: payload.ok === true,
        name: payload.name,
        link: typeof payload.link === 'string' ? payload.link : undefined,
        error: payload.error
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { ok: false, error: message }
    }
  }

  /** Выдать/обновить AWG peer-грант профилю (keypair + PSK + адрес). */
  async awgGrant(name: string): Promise<BackendGrantResult> {
    try {
      const stdout = await this.run(['awg-grant', '--name', name])
      const payload = extractJson(stdout) as { ok?: boolean; name?: string; error?: string }
      return { ok: payload.ok === true, name: payload.name, error: payload.error }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { ok: false, error: message }
    }
  }

  /** Клиентский .conf AWG peer-а профиля (импорт в AmneziaVPN, не V2Ray/HAPP). */
  async awgConf(name: string): Promise<AwgConfResult> {
    try {
      return parseAwgConf(await this.run(['awg-conf', '--name', name]))
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { ok: false, error: message }
    }
  }

  /**
   * Тумблер AWG 3.1 (HeaderProtectionKey + RandomTrailers). Внимание UI:
   * переключение меняет [Interface]-параметры — все выданные клиентские .conf
   * должны быть перекачаны; клиентам нужен AmneziaVPN >= 5.0.1.5.
   */
  async awg31(on: boolean): Promise<BackendToggleResult> {
    try {
      const stdout = await this.run(['awg-31', on ? '--on' : '--off'])
      const payload = extractJson(stdout) as {
        ok?: boolean
        three_enabled?: boolean
        disable_cookies?: boolean
        error?: string
      }
      return {
        ok: payload.ok === true,
        three_enabled: payload.three_enabled,
        disable_cookies: payload.disable_cookies,
        error: payload.error
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { ok: false, error: message }
    }
  }

  /**
   * Состояние Cloudflare WARP (выходной адрес вместо собственного IP сервера).
   * `configured` — есть зарегистрированное устройство, `mode` — выбранный режим,
   * `applied` — outbound реально присутствует в config.json.
   */
  async warpStatus(): Promise<WarpStatusResult> {
    try {
      const payload = extractJson(await this.run(['warp-status'])) as {
        ok?: boolean
        configured?: boolean
        mode?: string
        applied?: boolean
        mtu?: number
        endpoint?: string
        error?: string
      }
      const mode = (payload.mode ?? 'off') as WarpMode
      return {
        ok: payload.ok === true,
        configured: payload.configured === true,
        mode: mode === 'all' || mode === 'games-direct' ? mode : 'off',
        applied: payload.applied === true,
        mtu: payload.mtu,
        endpoint: payload.endpoint,
        error: payload.error
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { ok: false, configured: false, mode: 'off', applied: false, error: message }
    }
  }

  /**
   * Регистрация устройства WARP. Идемпотентно на стороне сервера: повторный
   * вызов вернёт `already: true`, а `force` перерегистрирует устройство (старые
   * ключи станут недействительны — выданных клиентам .conf это не касается).
   */
  async warpSetup(force = false): Promise<BackendSimpleResult> {
    try {
      const args = force ? ['warp-setup', '--force'] : ['warp-setup']
      const payload = extractJson(await this.run(args)) as {
        ok?: boolean
        already?: boolean
        registered?: boolean
        error?: string
      }
      return { ok: payload.ok === true, already: payload.already, error: payload.error }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { ok: false, error: message }
    }
  }

  /**
   * Переключение режима выхода. `all` — весь трафик через WARP; `games-direct`
   * — игры (geosite:category-games) напрямую, остальное через WARP; `off` —
   * вернуть catch-all в direct. Меняет routing и перезапускает Xray.
   */
  async warpMode(mode: WarpMode): Promise<WarpModeResult> {
    try {
      const payload = extractJson(await this.run(['warp-mode', mode])) as {
        ok?: boolean
        mode?: string
        error?: string
      }
      return { ok: payload.ok === true, mode: payload.mode as WarpMode | undefined, error: payload.error }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { ok: false, error: message }
    }
  }

  /**
   * Состояние каскада. Отдельный тип, а не WarpStatusResult: у каскада нет
   * режимов, зато есть адрес и транспорт upstream-ноды.
   */
  async cascadeStatus(): Promise<CascadeStatusResult> {
    try {
      const payload = extractJson(await this.run(['cascade', 'status'])) as CascadePayload
      return toCascadeResult(payload)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { ok: false, configured: false, enabled: false, error: message }
    }
  }

  /**
   * Включение/выключение каскада. Меняет routing и перезапускает Xray на
   * сервере, поэтому вызывающий перечитывает профили после успеха.
   */
  async cascadeToggle(on: boolean): Promise<CascadeStatusResult> {
    try {
      const payload = extractJson(await this.run(['cascade', on ? 'on' : 'off'])) as CascadePayload
      return toCascadeResult(payload)
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      return { ok: false, configured: false, enabled: false, error: message }
    }
  }
}
