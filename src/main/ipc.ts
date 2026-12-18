import { readdir, readFile, realpath, stat } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import {
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  nativeImage,
  shell,
  type IpcMainEvent,
  type IpcMainInvokeEvent
} from 'electron'
import {
  IpcChannel,
  type ClipboardImage,
  type PickedFolder,
  type ProjectsSnapshot
} from '@shared/ipc'
import { isAgentAnswer } from '@shared/agents'
import { isFileText, isProjectFilePath } from '@shared/files'
import { folderName, isProjectId } from '@shared/projects'
import { isPtyId, isPtyWrite, parsePtyCreateOptions, parsePtySize } from '@shared/pty'
import { suggestServerCommand } from '@shared/server'
import { parseSettingsPatch, type Settings } from '@shared/settings'
import { clipboardImageBytes, previewOf } from './clipboard-image'
import { readOriginal, readProjectFile, writeProjectFile } from './file-access'
import { isAppUrl, isExternalWebUrl } from './navigation'
import type { AgentMonitor } from './agents/monitor'
import type { FilesWatcher } from './files-watcher'
import type { ProjectsStore } from './projects-store'
import type { PtyManager } from './pty-manager'
import type { SessionStore } from './session-store'
import type { SettingsStore } from './settings-store'
import { processCwd } from './shell-cwd'
import { folderForShell, ShellFolders } from './shell-folders'
import type { UsageControls } from './usage/controls'
import type { UpdateControls } from './update-controls'

interface IpcDeps {
  agents: AgentMonitor
  usage: UsageControls
  update: UpdateControls
  store: SettingsStore
  projects: ProjectsStore
  session: SessionStore
  ptys: PtyManager
  files: FilesWatcher
  homeDir: string
  getAppUrl: () => string
  onSettingsChanged: (settings: Settings) => void
}

/** True when the path is an absolute folder that exists right now. */
export async function isExistingFolder(path: string): Promise<boolean> {
  if (!isAbsolute(path)) return false
  try {
    return (await stat(path)).isDirectory()
  } catch {
    return false
  }
}

/** Guesses a dev server command from the folder's package.json and lockfiles. */
export async function suggestServerFor(folder: string): Promise<string | null> {
  try {
    const [text, files] = await Promise.all([
      readFile(join(folder, 'package.json'), 'utf8'),
      readdir(folder)
    ])
    return suggestServerCommand(JSON.parse(text) as unknown, files)
  } catch {
    return null
  }
}

export function registerIpcHandlers({
  agents,
  usage,
  update,
  store,
  projects,
  session,
  ptys,
  files,
  homeDir,
  getAppUrl,
  onSettingsChanged
}: IpcDeps): void {
  /** Only our own page may call into the main process. */
  const isTrusted = (event: IpcMainInvokeEvent | IpcMainEvent): boolean =>
    isAppUrl(event.senderFrame?.url ?? '', getAppUrl())

  const assertTrustedSender = (event: IpcMainInvokeEvent): void => {
    if (!isTrusted(event)) throw new Error('Blocked IPC call from an untrusted frame')
  }

  ipcMain.handle(IpcChannel.SettingsGet, (event) => {
    assertTrustedSender(event)
    return store.current
  })

  ipcMain.handle(IpcChannel.SettingsUpdate, async (event, input: unknown) => {
    assertTrustedSender(event)
    const patch = parseSettingsPatch(input)
    if (!patch) throw new Error('Invalid settings patch')
    const settings = await store.update(patch)
    onSettingsChanged(settings)
    return settings
  })

  ipcMain.handle(IpcChannel.ProjectsGet, (event): ProjectsSnapshot => {
    assertTrustedSender(event)
    return { state: projects.current, homeDir }
  })

  ipcMain.handle(IpcChannel.ProjectsSave, async (event, input: unknown) => {
    assertTrustedSender(event)
    return projects.save(input)
  })

  ipcMain.handle(IpcChannel.PickFolder, async (event): Promise<PickedFolder | null> => {
    assertTrustedSender(event)
    const window = BrowserWindow.fromWebContents(event.sender)
    const options: Electron.OpenDialogOptions = {
      properties: ['openDirectory', 'createDirectory'],
      defaultPath: homeDir
    }
    const result = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options)
    const path = result.filePaths[0]
    if (result.canceled || path === undefined) return null
    return { path, name: folderName(path) }
  })

  ipcMain.handle(IpcChannel.PtyCreate, async (event, input: unknown) => {
    assertTrustedSender(event)
    const options = parsePtyCreateOptions(input)
    if (!options) throw new Error('Invalid terminal options')
    // A project folder may have been moved or deleted: start at home instead.
    const { cwd, ...size } = options
    const usable = cwd !== undefined && (await isExistingFolder(cwd))
    return ptys.create(event.sender.id, usable ? { ...size, cwd } : size)
  })

  // Keystrokes and resizes are fire-and-forget: no round trip per key.
  ipcMain.on(IpcChannel.PtyWrite, (event, id: unknown, data: unknown) => {
    if (!isTrusted(event) || !isPtyId(id) || !isPtyWrite(data)) return
    ptys.write(event.sender.id, id, data)
  })

  ipcMain.on(IpcChannel.PtyResize, (event, id: unknown, size: unknown) => {
    const parsed = parsePtySize(size)
    if (!isTrusted(event) || !isPtyId(id) || !parsed) return
    ptys.resize(event.sender.id, id, parsed.cols, parsed.rows)
  })

  ipcMain.on(IpcChannel.PtyKill, (event, id: unknown) => {
    if (!isTrusted(event) || !isPtyId(id)) return
    ptys.kill(event.sender.id, id)
  })

  ipcMain.handle(IpcChannel.PtyCwd, async (event, id: unknown) => {
    assertTrustedSender(event)
    if (!isPtyId(id)) throw new Error('Invalid terminal id')
    const pid = ptys.pidOf(event.sender.id, id)
    return pid === null ? null : processCwd(pid)
  })

  ipcMain.handle(IpcChannel.SessionGet, (event) => {
    assertTrustedSender(event)
    return session.current
  })

  ipcMain.handle(IpcChannel.SessionSave, async (event, input: unknown) => {
    assertTrustedSender(event)
    return session.save(input)
  })

  // The page names a saved project; the folder and command come from the saved
  // list, never from the message itself.
  ipcMain.handle(IpcChannel.ServerSuggest, async (event, projectId: unknown) => {
    assertTrustedSender(event)
    const project = isProjectId(projectId) ? projects.find(projectId) : undefined
    return project ? suggestServerFor(project.path) : null
  })

  ipcMain.handle(IpcChannel.ServerStart, async (event, projectId: unknown, size: unknown) => {
    assertTrustedSender(event)
    const parsed = parsePtySize(size)
    const project = isProjectId(projectId) ? projects.find(projectId) : undefined
    if (!parsed || !project?.serverCommand) throw new Error('No server command for this project')
    if (!(await isExistingFolder(project.path))) throw new Error('The project folder is missing')
    return ptys.create(event.sender.id, {
      ...parsed,
      cwd: project.path,
      command: project.serverCommand
    })
  })

  ipcMain.handle(IpcChannel.ServerStop, async (event, id: unknown) => {
    assertTrustedSender(event)
    if (!isPtyId(id)) throw new Error('Invalid terminal id')
    await ptys.stop(event.sender.id, id)
  })

  // Folders that home-folder shells were found in; the main process finds
  // each one itself from the shell's process, never from a message.
  const shellFolders = new ShellFolders()
  // Shells report their folder with links resolved, so home is known both ways.
  const homes = realpath(homeDir).then(
    (real) => [homeDir, real],
    () => [homeDir]
  )

  /** The folder behind a saved project's id or a shell folder's id. */
  const rootOf = (projectId: unknown): string | undefined => {
    if (!isProjectId(projectId)) return undefined
    return projects.find(projectId)?.path ?? shellFolders.rootOf(projectId)
  }

  ipcMain.handle(IpcChannel.FilesShellFolder, async (event, ptyId: unknown) => {
    assertTrustedSender(event)
    if (!isPtyId(ptyId)) throw new Error('Invalid terminal id')
    const pid = ptys.pidOf(event.sender.id, ptyId)
    const cwd = pid === null ? null : await processCwd(pid)
    const root = cwd === null ? null : await folderForShell(cwd, await homes)
    return root === null ? null : shellFolders.add(root)
  })

  // As with servers, the folder comes from the saved project, not the message.
  ipcMain.handle(IpcChannel.FilesOpen, async (event, projectId: unknown) => {
    assertTrustedSender(event)
    const root = rootOf(projectId)
    if (root === undefined || !isProjectId(projectId)) throw new Error('Unknown project')
    if (!(await isExistingFolder(root))) throw new Error('The project folder is missing')
    return files.open(event.sender.id, projectId, root)
  })

  ipcMain.on(IpcChannel.FilesClose, (event, projectId: unknown) => {
    if (!isTrusted(event) || !isProjectId(projectId)) return
    files.close(event.sender.id, projectId)
  })

  /** A saved project's or shell folder's folder and a safe relative path in it, or an error. */
  const projectFile = (projectId: unknown, path: unknown): { root: string; path: string } => {
    const root = rootOf(projectId)
    if (root === undefined) throw new Error('Unknown project')
    if (!isProjectFilePath(path)) throw new Error('Invalid file path')
    return { root, path }
  }

  ipcMain.handle(IpcChannel.FilesRead, async (event, projectId: unknown, path: unknown) => {
    assertTrustedSender(event)
    const file = projectFile(projectId, path)
    return readProjectFile(file.root, file.path)
  })

  ipcMain.handle(
    IpcChannel.FilesWrite,
    async (event, projectId: unknown, path: unknown, content: unknown, baseMtimeMs: unknown) => {
      assertTrustedSender(event)
      const file = projectFile(projectId, path)
      if (!isFileText(content)) throw new Error('Invalid file text')
      if (typeof baseMtimeMs !== 'number' || !Number.isFinite(baseMtimeMs)) {
        throw new Error('Invalid file time')
      }
      return writeProjectFile(file.root, file.path, content, baseMtimeMs)
    }
  )

  ipcMain.handle(IpcChannel.FilesOriginal, async (event, projectId: unknown, path: unknown) => {
    assertTrustedSender(event)
    const file = projectFile(projectId, path)
    return readOriginal(file.root, file.path)
  })

  ipcMain.handle(IpcChannel.AgentsAnswer, (event, ptyId: unknown, answer: unknown) => {
    assertTrustedSender(event)
    if (!isPtyId(ptyId) || !isAgentAnswer(answer)) throw new Error('Invalid answer')
    return agents.answer(event.sender.id, ptyId, answer)
  })

  ipcMain.handle(IpcChannel.UsageGet, (event) => {
    assertTrustedSender(event)
    return usage.current()
  })

  ipcMain.handle(IpcChannel.UsageLinkClaude, (event) => {
    assertTrustedSender(event)
    return usage.link(event.sender.id)
  })

  ipcMain.handle(IpcChannel.UsageUnlinkClaude, (event) => {
    assertTrustedSender(event)
    return usage.unlink(event.sender.id)
  })

  ipcMain.handle(IpcChannel.UpdateGet, (event) => {
    assertTrustedSender(event)
    return update.current()
  })

  ipcMain.handle(IpcChannel.UpdateDownload, async (event) => {
    assertTrustedSender(event)
    await update.download()
  })

  ipcMain.handle(IpcChannel.UpdateRestart, (event) => {
    assertTrustedSender(event)
    update.restart()
  })

  ipcMain.handle(IpcChannel.UpdateOpenPage, async (event) => {
    assertTrustedSender(event)
    await update.openPage()
  })

  ipcMain.handle(IpcChannel.OpenExternal, async (event, url: unknown) => {
    assertTrustedSender(event)
    if (typeof url !== 'string' || !isExternalWebUrl(url)) throw new Error('Invalid link')
    await shell.openExternal(url)
  })

  // Read only when the user pastes in a terminal, for the preview of the
  // picture Claude Code shows as [Image #N]. Nothing is written to disk.
  ipcMain.handle(IpcChannel.ClipboardImage, async (event): Promise<ClipboardImage | null> => {
    assertTrustedSender(event)
    const bytes = await clipboardImageBytes(() => clipboard.read())
    return bytes ? previewOf(nativeImage.createFromBuffer(bytes)) : null
  })
}
