import { BrowserWindow, dialog } from 'electron'
import type { UsageLinkResult, UsageSnapshot } from '@shared/usage'
import type { ClaudeBridge } from './claude-bridge'
import type { UsageMonitor } from './monitor'

/** Words for the confirmation boxes, in the system language like the menu. */
const WORDS = {
  en: {
    linkMessage: 'Show Claude Code’s limits in Meu Terminal?',
    linkDetail: (settings: string) =>
      `Meu Terminal will add a status line to ${settings}. After each reply, Claude Code ` +
      'passes its model and plan limits to it, and Meu Terminal keeps a copy while Claude ' +
      'Code runs in its own terminals.\n\nIf you have a status line already, it keeps ' +
      'working and runs right after. You can undo this from the limits panel.',
    link: 'Set Up',
    unlinkMessage: 'Stop showing Claude Code’s limits?',
    unlinkDetail: (settings: string) =>
      `Meu Terminal will put back the status line you had in ${settings}, or none if you had none.`,
    unlink: 'Undo Setup',
    cancel: 'Cancel',
    invalidMessage: 'Meu Terminal didn’t change Claude Code’s settings',
    invalidDetail: (settings: string) =>
      `${settings} isn’t valid JSON, so it was left as it is. Fix the file, then try again.`
  },
  'pt-BR': {
    linkMessage: 'Mostrar os limites do Claude Code no Meu Terminal?',
    linkDetail: (settings: string) =>
      `O Meu Terminal vai adicionar uma status line em ${settings}. Depois de cada resposta, ` +
      'o Claude Code passa a ela o modelo e os limites do plano, e o Meu Terminal guarda uma ' +
      'cópia enquanto o Claude Code roda nos terminais dele.\n\nSe você já tem uma status ' +
      'line, ela continua funcionando e roda logo depois. Dá para desfazer no painel de limites.',
    link: 'Configurar',
    unlinkMessage: 'Parar de mostrar os limites do Claude Code?',
    unlinkDetail: (settings: string) =>
      `O Meu Terminal vai devolver a status line que você tinha em ${settings}, ou nenhuma se não tinha.`,
    unlink: 'Desfazer',
    cancel: 'Cancelar',
    invalidMessage: 'O Meu Terminal não mudou as configurações do Claude Code',
    invalidDetail: (settings: string) =>
      `${settings} não é um JSON válido, então ficou como estava. Corrija o arquivo e tente de novo.`
  }
} as const

export interface UsageControls {
  current(): UsageSnapshot
  link(ownerId: number): Promise<UsageLinkResult>
  unlink(ownerId: number): Promise<UsageLinkResult>
}

interface UsageControlsDeps {
  monitor: UsageMonitor
  bridge: ClaudeBridge
  locale: () => keyof typeof WORDS
  /** The settings file as shown to people, with ~ for home. */
  shownSettingsPath: string
}

function windowOf(ownerId: number): BrowserWindow | undefined {
  // Electron's own static getters return real windows; the rule can't see that.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
  return BrowserWindow.getAllWindows().find((window) => window.webContents.id === ownerId)
}

async function ask(
  ownerId: number,
  options: { message: string; detail: string; confirm: string; cancel: string }
): Promise<boolean> {
  const box = {
    type: 'question' as const,
    message: options.message,
    detail: options.detail,
    buttons: [options.confirm, options.cancel],
    defaultId: 0,
    cancelId: 1,
    noLink: true
  }
  const window = windowOf(ownerId)
  const { response } = window
    ? await dialog.showMessageBox(window, box)
    : await dialog.showMessageBox(box)
  return response === 0
}

/** Setting up and undoing the bridge, each after a native confirmation. */
export function usageControls({
  monitor,
  bridge,
  locale,
  shownSettingsPath
}: UsageControlsDeps): UsageControls {
  const words = () => WORDS[locale()]

  const refuse = async (ownerId: number): Promise<UsageLinkResult> => {
    const window = windowOf(ownerId)
    const box = {
      type: 'warning' as const,
      message: words().invalidMessage,
      detail: words().invalidDetail(shownSettingsPath)
    }
    if (window) await dialog.showMessageBox(window, box)
    else await dialog.showMessageBox(box)
    return 'invalid-settings'
  }

  return {
    current: () => monitor.current,
    async link(ownerId) {
      if (!(await bridge.canLink())) return refuse(ownerId)
      const confirmed = await ask(ownerId, {
        message: words().linkMessage,
        detail: words().linkDetail(shownSettingsPath),
        confirm: words().link,
        cancel: words().cancel
      })
      if (!confirmed) return 'cancelled'
      const result = await bridge.link()
      await monitor.tick()
      if (result.ok) return 'linked'
      return result.reason === 'invalid-settings' ? refuse(ownerId) : 'failed'
    },
    async unlink(ownerId) {
      const confirmed = await ask(ownerId, {
        message: words().unlinkMessage,
        detail: words().unlinkDetail(shownSettingsPath),
        confirm: words().unlink,
        cancel: words().cancel
      })
      if (!confirmed) return 'cancelled'
      const result = await bridge.unlink()
      await monitor.tick()
      if (result.ok || result.reason === 'not-ours') return 'unlinked'
      return result.reason === 'invalid-settings' ? refuse(ownerId) : 'failed'
    }
  }
}
