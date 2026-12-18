import { useStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import type { CursorStyle, Settings } from '@shared/settings'
import { fontStack } from '@shared/theme/fonts'
import { typography } from '@shared/theme/tokens'
import { useSettingsStore } from './settings-context'

/** How text looks in the terminal and the editor, from Settings. */
export interface TextLook {
  /** CSS font stack. */
  fontFamily: string
  /** Line height as a multiple of the font size. */
  lineHeight: number
  cursorStyle: CursorStyle
  cursorBlink: boolean
}

export function textLookOf(settings: Settings): TextLook {
  return {
    fontFamily: fontStack(settings.fontFamily),
    lineHeight: typography.lineSpacing[settings.lineSpacing],
    cursorStyle: settings.cursorStyle,
    cursorBlink: settings.cursorBlink
  }
}

export function useTextLook(): TextLook {
  const store = useSettingsStore()
  return useStore(
    store,
    useShallow((state) => textLookOf(state.settings))
  )
}
