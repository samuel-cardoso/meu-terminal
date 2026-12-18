import { chmod, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { readJsonFile, writeJsonFileAtomic } from '../json-file'
import { CLAUDE_STATUS_FILE } from './claude'
import { objectAt, parseJsonObject, textAt, type Json } from './tail'

export const BRIDGE_SCRIPT_NAME = 'claude-statusline.sh'
const PREVIOUS_NAME = 'claude-statusline.previous'
const BACKUP_NAME = 'claude-statusline-backup.json'

/** The variable that tells the bridge, inside our shells, where to write. */
export const STATUS_DIR_VARIABLE = 'MEU_TERMINAL_STATUS_DIR'

/**
 * Claude Code runs a status line command after each reply and passes it
 * its session details as JSON. This one keeps a copy for Meu Terminal,
 * only inside Meu Terminal's own shells, then runs the status line the
 * user had before with the same input, so theirs keeps working.
 */
export const BRIDGE_SCRIPT = `#!/bin/sh
# Meu Terminal: status line bridge for Claude Code.
# Claude Code passes its model and plan limits as JSON on stdin. Inside
# Meu Terminal a copy goes to the app's status folder for the status bar.
# Then the status line you had before, if any, runs with the same input.
here=$(cd "$(dirname "$0")" && pwd)
input=$(cat)
dir=$${STATUS_DIR_VARIABLE}
if [ -n "$dir" ] && [ -d "$dir" ]; then
  printf '%s' "$input" > "$dir/${CLAUDE_STATUS_FILE}.$$.tmp" &&
    mv -f "$dir/${CLAUDE_STATUS_FILE}.$$.tmp" "$dir/${CLAUDE_STATUS_FILE}"
fi
previous="$here/${PREVIOUS_NAME}"
if [ -s "$previous" ]; then
  printf '%s' "$input" | sh -c "$(cat "$previous")"
fi
`

/** Quotes a path for a POSIX shell. */
export const shellQuote = (path: string): string => `'${path.replaceAll("'", `'\\''`)}'`

export type BridgeResult =
  { ok: true; linked: boolean } | { ok: false; reason: 'invalid-settings' | 'not-ours' | 'failed' }

export interface ClaudeBridgeOptions {
  /** Where the bridge script lives (inside the app's user data). */
  binDir: string
  /** Where the backup of the user's own status line is kept. */
  dataDir: string
  /** Claude Code's folder, holding settings.json. */
  configDir: string
}

/**
 * Sets up and removes the status line bridge in Claude Code's settings.
 * Only ever on the user's own click, after they confirm what changes.
 */
export class ClaudeBridge {
  readonly #options: ClaudeBridgeOptions

  constructor(options: ClaudeBridgeOptions) {
    this.#options = options
  }

  get settingsPath(): string {
    return join(this.#options.configDir, 'settings.json')
  }

  get scriptPath(): string {
    return join(this.#options.binDir, BRIDGE_SCRIPT_NAME)
  }

  get command(): string {
    return shellQuote(this.scriptPath)
  }

  /** The settings as an object; {} when the file is missing, null when it's broken. */
  async #readSettings(): Promise<Json | null> {
    let text: string
    try {
      text = await readFile(this.settingsPath, 'utf8')
    } catch {
      return {}
    }
    if (text.trim() === '') return {}
    return parseJsonObject(text)
  }

  #isOurs(statusLine: unknown): boolean {
    return textAt(objectAt(statusLine)?.command) === this.command
  }

  async isLinked(): Promise<boolean> {
    const settings = await this.#readSettings()
    return settings !== null && this.#isOurs(settings.statusLine)
  }

  /** Whether the settings can be changed safely: a missing or valid file. */
  async canLink(): Promise<boolean> {
    return (await this.#readSettings()) !== null
  }

  async link(): Promise<BridgeResult> {
    const settings = await this.#readSettings()
    if (settings === null) return { ok: false, reason: 'invalid-settings' }
    try {
      await mkdir(this.#options.binDir, { recursive: true })
      await writeFile(this.scriptPath, BRIDGE_SCRIPT, 'utf8')
      await chmod(this.scriptPath, 0o755)
      if (this.#isOurs(settings.statusLine)) return { ok: true, linked: true }

      const previous = objectAt(settings.statusLine)
      const previousCommand = previous?.type === 'command' ? textAt(previous.command) : null
      await writeFile(join(this.#options.binDir, PREVIOUS_NAME), previousCommand ?? '', 'utf8')
      await writeJsonFileAtomic(join(this.#options.dataDir, BACKUP_NAME), {
        statusLine: settings.statusLine ?? null
      })
      const statusLine: Json = { type: 'command', command: this.command }
      if (typeof previous?.padding === 'number') statusLine.padding = previous.padding
      await writeJsonFileAtomic(this.settingsPath, { ...settings, statusLine })
      return { ok: true, linked: true }
    } catch {
      return { ok: false, reason: 'failed' }
    }
  }

  /** Puts back the user's own status line, or none if they had none. */
  async unlink(): Promise<BridgeResult> {
    const settings = await this.#readSettings()
    if (settings === null) return { ok: false, reason: 'invalid-settings' }
    if (!this.#isOurs(settings.statusLine)) return { ok: false, reason: 'not-ours' }
    try {
      const backup = objectAt(await readJsonFile(join(this.#options.dataDir, BACKUP_NAME)))
      const restored = objectAt(backup?.statusLine)
      const rest = Object.fromEntries(
        Object.entries(settings).filter(([key]) => key !== 'statusLine')
      )
      await writeJsonFileAtomic(
        this.settingsPath,
        restored ? { ...rest, statusLine: restored } : rest
      )
      await rm(join(this.#options.dataDir, BACKUP_NAME), { force: true })
      await rm(join(this.#options.binDir, PREVIOUS_NAME), { force: true })
      return { ok: true, linked: false }
    } catch {
      return { ok: false, reason: 'failed' }
    }
  }
}
