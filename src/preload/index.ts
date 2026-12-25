import { contextBridge, ipcRenderer } from 'electron'
import type { Dns01Input } from '@shared/dns01'
import type {
  AwgConfResult,
  BackendGrantResult,
  BackendSimpleResult,
  BackendStartResult,
  BackendStatusResult,
  BackendToggleResult,
  CascadeStatusResult,
  DeployEvent,
  Dns01RepairResult,
  Dns01StatusResult,
  Hysteria2LinkResult,
  Hysteria2SubbodyResult,
  WarpMode,
  WarpModeResult,
  WarpStatusResult,
  DeployStartPayload,
  ElectronAPI,
  ImportProgressEvent,
  PrivateKeyReference,
  ImportResult,
  ImportServerPayload,
  ProfileCreateInput,
  ProfileCreateResult,
  ProfileDeleteResult,
  ProfileExpireInput,
  ProfileExpireResult,
  ProfileFingerprintInput,
  ProfileFingerprintResult,
  ProfileLimitInput,
  ProfileLimitResult,
  ProfilePortInput,
  ProfilePortResult,
  ProfilePqInput,
  ProfilePqResult,
  ProfileRevokeInput,
  ProfileRevokeResult,
  ProfileSniInput,
  ProfileSniResult,
  SniListResult,
  Server,
  ServerMaintenanceResult,
  ServerProfile,
  SshAccessInput,
  SshProtectStatusResult,
  SubscriptionResult
} from '@shared/types'

const api: ElectronAPI = {
  ssh: {
    selectPrivateKey: (): Promise<PrivateKeyReference | null> =>
      ipcRenderer.invoke('ssh:selectPrivateKey')
  },

  servers: {
    list: (): Promise<Server[]> => ipcRenderer.invoke('servers:list'),
    import: (payload: ImportServerPayload): Promise<ImportResult> =>
      ipcRenderer.invoke('servers:import', payload),
    onImportEvent: (callback: (event: ImportProgressEvent) => void): (() => void) => {
      const listener = (_e: Electron.IpcRendererEvent, event: ImportProgressEvent): void =>
        callback(event)
      ipcRenderer.on('servers:importEvent', listener)
      return () => ipcRenderer.removeListener('servers:importEvent', listener)
    },
    remove: (id: string): Promise<void> => ipcRenderer.invoke('servers:remove', id),
    get: (id: string): Promise<Server | null> => ipcRenderer.invoke('servers:get', id),
    check: (id: string): Promise<boolean> => ipcRenderer.invoke('servers:check', id),
    forgetHostKey: (id: string): Promise<void> =>
      ipcRenderer.invoke('servers:forgetHostKey', id)
  },

  deploy: {
    start: (payload: DeployStartPayload): void => {
      ipcRenderer.send('deploy:start', payload)
    },
    onEvent: (callback: (event: DeployEvent) => void): (() => void) => {
      const listener = (_e: Electron.IpcRendererEvent, event: DeployEvent): void =>
        callback(event)
      ipcRenderer.on('deploy:event', listener)
      return () => ipcRenderer.removeListener('deploy:event', listener)
    }
  },

  subscription: {
    fetch: (serverId: string): Promise<SubscriptionResult> =>
      ipcRenderer.invoke('subscription:fetch', serverId)
  },

  profiles: {
    list: (
      serverId: string,
      access: SshAccessInput
    ): Promise<{ ok: boolean; profiles: ServerProfile[]; error?: string }> =>
      ipcRenderer.invoke('profiles:list', serverId, access),
    create: (
      serverId: string,
      access: SshAccessInput,
      input: ProfileCreateInput
    ): Promise<ProfileCreateResult> =>
      ipcRenderer.invoke('profiles:create', serverId, access, input),
    remove: (
      serverId: string,
      access: SshAccessInput,
      name: string
    ): Promise<ProfileDeleteResult> =>
      ipcRenderer.invoke('profiles:remove', serverId, access, name),
    changeFingerprint: (
      serverId: string,
      access: SshAccessInput,
      input: ProfileFingerprintInput
    ): Promise<ProfileFingerprintResult> =>
      ipcRenderer.invoke('profiles:changeFingerprint', serverId, access, input),
    changeSni: (
      serverId: string,
      access: SshAccessInput,
      input: ProfileSniInput
    ): Promise<ProfileSniResult> =>
      ipcRenderer.invoke('profiles:changeSni', serverId, access, input),
    sniList: (serverId: string, access: SshAccessInput): Promise<SniListResult> =>
      ipcRenderer.invoke('profiles:sniList', serverId, access),
    changePort: (
      serverId: string,
      access: SshAccessInput,
      input: ProfilePortInput
    ): Promise<ProfilePortResult> =>
      ipcRenderer.invoke('profiles:changePort', serverId, access, input),
    revoke: (
      serverId: string,
      access: SshAccessInput,
      input: ProfileRevokeInput
    ): Promise<ProfileRevokeResult> =>
      ipcRenderer.invoke('profiles:revoke', serverId, access, input),
    setExpire: (
      serverId: string,
      access: SshAccessInput,
      input: ProfileExpireInput
    ): Promise<ProfileExpireResult> =>
      ipcRenderer.invoke('profiles:setExpire', serverId, access, input),
    setLimit: (
      serverId: string,
      access: SshAccessInput,
      input: ProfileLimitInput
    ): Promise<ProfileLimitResult> =>
      ipcRenderer.invoke('profiles:setLimit', serverId, access, input),
    addPq: (
      serverId: string,
      access: SshAccessInput,
      input: ProfilePqInput
    ): Promise<ProfilePqResult> =>
      ipcRenderer.invoke('profiles:addPq', serverId, access, input)
  },

  dns01: {
    status: (serverId: string, access: SshAccessInput): Promise<Dns01StatusResult> =>
      ipcRenderer.invoke('dns01:status', serverId, access),
    setup: (
      serverId: string,
      access: SshAccessInput,
      input: Dns01Input
    ): Promise<Dns01RepairResult> => ipcRenderer.invoke('dns01:setup', serverId, access, input),
    repair: (
      serverId: string,
      access: SshAccessInput,
      input: Dns01Input
    ): Promise<Dns01RepairResult> => ipcRenderer.invoke('dns01:repair', serverId, access, input)
  },

  backends: {
    status: (serverId: string, access: SshAccessInput): Promise<BackendStatusResult> =>
      ipcRenderer.invoke('backends:status', serverId, access),
    start: (
      serverId: string,
      access: SshAccessInput,
      type: 'hysteria2' | 'awg'
    ): Promise<BackendStartResult> =>
      ipcRenderer.invoke('backends:start', serverId, access, type),
    hysteria2Grant: (
      serverId: string,
      access: SshAccessInput,
      name: string
    ): Promise<BackendGrantResult> =>
      ipcRenderer.invoke('backends:hysteria2Grant', serverId, access, name),
    hysteria2Install: (
      serverId: string,
      access: SshAccessInput,
      grantAll: boolean
    ): Promise<BackendSimpleResult> =>
      ipcRenderer.invoke('backends:hysteria2Install', serverId, access, grantAll),
    hysteria2Uninstall: (
      serverId: string,
      access: SshAccessInput
    ): Promise<BackendSimpleResult> =>
      ipcRenderer.invoke('backends:hysteria2Uninstall', serverId, access),
    hysteria2Subbody: (
      serverId: string,
      access: SshAccessInput,
      on: boolean
    ): Promise<Hysteria2SubbodyResult> =>
      ipcRenderer.invoke('backends:hysteria2Subbody', serverId, access, on),
    hysteria2Link: (
      serverId: string,
      access: SshAccessInput,
      name: string
    ): Promise<Hysteria2LinkResult> =>
      ipcRenderer.invoke('backends:hysteria2Link', serverId, access, name),
    awgGrant: (
      serverId: string,
      access: SshAccessInput,
      name: string
    ): Promise<BackendGrantResult> =>
      ipcRenderer.invoke('backends:awgGrant', serverId, access, name),
    awgInstall: (
      serverId: string,
      access: SshAccessInput,
      grantAll: boolean
    ): Promise<BackendSimpleResult> =>
      ipcRenderer.invoke('backends:awgInstall', serverId, access, grantAll),
    awgUninstall: (serverId: string, access: SshAccessInput): Promise<BackendSimpleResult> =>
      ipcRenderer.invoke('backends:awgUninstall', serverId, access),
    awgConf: (serverId: string, access: SshAccessInput, name: string): Promise<AwgConfResult> =>
      ipcRenderer.invoke('backends:awgConf', serverId, access, name),
    awg31: (serverId: string, access: SshAccessInput, on: boolean): Promise<BackendToggleResult> =>
      ipcRenderer.invoke('backends:awg31', serverId, access, on),
    warpStatus: (serverId: string, access: SshAccessInput): Promise<WarpStatusResult> =>
      ipcRenderer.invoke('backends:warpStatus', serverId, access),
    warpSetup: (
      serverId: string,
      access: SshAccessInput,
      force: boolean
    ): Promise<BackendSimpleResult> =>
      ipcRenderer.invoke('backends:warpSetup', serverId, access, force),
    warpMode: (
      serverId: string,
      access: SshAccessInput,
      mode: WarpMode
    ): Promise<WarpModeResult> => ipcRenderer.invoke('backends:warpMode', serverId, access, mode),
    cascadeStatus: (serverId: string, access: SshAccessInput): Promise<CascadeStatusResult> =>
      ipcRenderer.invoke('backends:cascadeStatus', serverId, access),
    cascadeToggle: (
      serverId: string,
      access: SshAccessInput,
      on: boolean
    ): Promise<CascadeStatusResult> =>
      ipcRenderer.invoke('backends:cascadeToggle', serverId, access, on)
  },

  security: {
    sshProtectStatus: (
      serverId: string,
      access: SshAccessInput
    ): Promise<SshProtectStatusResult> =>
      ipcRenderer.invoke('security:sshProtectStatus', serverId, access),
    sshProtectEnable: (
      serverId: string,
      access: SshAccessInput
    ): Promise<SshProtectStatusResult> =>
      ipcRenderer.invoke('security:sshProtectEnable', serverId, access),
    sshProtectDisable: (
      serverId: string,
      access: SshAccessInput
    ): Promise<SshProtectStatusResult> =>
      ipcRenderer.invoke('security:sshProtectDisable', serverId, access)
  },

  server: {
    update: (
      serverId: string,
      access: SshAccessInput,
      branch?: string
    ): Promise<ServerMaintenanceResult> =>
      ipcRenderer.invoke('server:update', serverId, access, branch),
    uninstall: (serverId: string, access: SshAccessInput): Promise<ServerMaintenanceResult> =>
      ipcRenderer.invoke('server:uninstall', serverId, access)
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.api = api
}
