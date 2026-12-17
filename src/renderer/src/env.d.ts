import type { MeuTerminalApi } from '@shared/ipc'

declare global {
  interface Window {
    /** Exposed by src/preload/index.ts. */
    readonly meuTerminal: MeuTerminalApi
  }
}

export {}
