import { BrowserWindow, dialog } from 'electron'
import type { CheckResult, Updater } from './updater'

/** Words for the boxes after "Check for Updates…", in the system language like the menu. */
const WORDS = {
  en: {
    upToDate: 'Meu Terminal is up to date',
    upToDateDetail: (version: string) => `You have the newest version, ${version}.`,
    found: (version: string) => `Meu Terminal ${version} is out`,
    foundDetail:
      'Meu Terminal downloads it and checks it, then puts it in place when you restart. Your projects and session stay as they are.',
    foundManualDetail:
      'Meu Terminal can only update itself from the Applications folder. Download the new version from its page.',
    update: 'Update',
    download: 'Download',
    later: 'Later',
    ok: 'OK',
    preparing: (version: string) => `Meu Terminal ${version} is almost ready`,
    preparingDetail:
      'Its files are still being put up. Meu Terminal looks again in a few minutes and shows it at the bottom of the window.',
    failed: 'Meu Terminal couldn’t check for updates',
    failedDetail: 'Check your connection and try again.'
  },
  'pt-BR': {
    upToDate: 'O Meu Terminal está atualizado',
    upToDateDetail: (version: string) => `Você está com a versão mais nova, ${version}.`,
    found: (version: string) => `Saiu o Meu Terminal ${version}`,
    foundDetail:
      'O Meu Terminal baixa e confere a versão nova, e ela entra quando você reiniciar. Seus projetos e a sessão continuam como estão.',
    foundManualDetail:
      'O Meu Terminal só se atualiza sozinho quando está na pasta Aplicativos. Baixe a versão nova pela página dela.',
    update: 'Atualizar',
    download: 'Baixar',
    later: 'Depois',
    ok: 'OK',
    preparing: (version: string) => `O Meu Terminal ${version} está quase pronto`,
    preparingDetail:
      'Os arquivos dele ainda estão subindo. O Meu Terminal procura de novo em alguns minutos e mostra a versão na barra de baixo da janela.',
    failed: 'O Meu Terminal não conseguiu procurar atualizações',
    failedDetail: 'Confira a sua conexão e tente de novo.'
  }
} as const

export type UpdateLocale = keyof typeof WORDS

interface CheckDeps {
  updater: Updater
  /** Looks for a new version, keeping to the app's schedule of looks. */
  check: () => Promise<CheckResult>
  currentVersion: string
  locale: UpdateLocale
  openPage: (url: string) => void
}

async function show(options: Electron.MessageBoxOptions): Promise<number> {
  const window = BrowserWindow.getFocusedWindow()
  const { response } = window
    ? await dialog.showMessageBox(window, options)
    : await dialog.showMessageBox(options)
  return response
}

/** "Check for Updates…" from the menu: checks now and says what it found. */
export async function checkFromMenu({
  updater,
  check,
  currentVersion,
  locale,
  openPage
}: CheckDeps): Promise<void> {
  const t = WORDS[locale]
  const result = await check()
  const state = updater.current
  if (result === 'failed') {
    await show({ type: 'warning', message: t.failed, detail: t.failedDetail, buttons: [t.ok] })
    return
  }
  const preparing = updater.preparing
  if (result === 'preparing' && preparing) {
    await show({
      type: 'info',
      message: t.preparing(preparing),
      detail: t.preparingDetail,
      buttons: [t.ok]
    })
    return
  }
  if (result === 'none' || state.kind === 'none') {
    await show({
      type: 'info',
      message: t.upToDate,
      detail: t.upToDateDetail(currentVersion),
      buttons: [t.ok]
    })
    return
  }
  // A download under way or done already shows at the bottom of the window.
  if (state.kind !== 'available') return
  const manual = state.blocked !== null
  const response = await show({
    type: 'info',
    message: t.found(state.version),
    detail: manual ? t.foundManualDetail : t.foundDetail,
    buttons: [manual ? t.download : t.update, t.later],
    defaultId: 0,
    cancelId: 1
  })
  if (response !== 0) return
  if (manual) openPage(state.pageUrl)
  else void updater.download()
}
