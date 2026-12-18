import { useEffect, useId, useRef, type CSSProperties } from 'react'
import { useStore } from 'zustand'
import {
  CURSOR_STYLES,
  DIFF_LAYOUTS,
  LINE_SPACINGS,
  TERMINAL_FONT_SIZE,
  type SettingsPatch
} from '@shared/settings'
import { FONT_NAMES, type FontFamily } from '@shared/theme/fonts'
import { useMessages } from '@renderer/i18n/use-messages'
import { useSettingsStore } from '@renderer/state/settings-context'
import { themeChoiceOf, type ThemeChoice } from '@renderer/state/settings'
import { textLookOf } from '@renderer/state/text-look'
import styles from './SettingsDialog.module.css'

const THEME_CHOICES: readonly ThemeChoice[] = ['dark', 'light', 'system']

interface ChoiceProps<T extends string> {
  name: string
  legend: string
  options: readonly T[]
  labels: Readonly<Record<T, string>>
  value: T
  onChange: (value: T) => void
}

/** A row of buttons where one is picked: radio buttons, drawn as a segmented control. */
function Choice<T extends string>({
  name,
  legend,
  options,
  labels,
  value,
  onChange
}: ChoiceProps<T>) {
  return (
    <fieldset className={styles.row}>
      <legend className={styles.rowLabel}>{legend}</legend>
      <div className={styles.segments}>
        {options.map((option) => (
          <label key={option} className={styles.segment}>
            <input
              type="radio"
              name={name}
              value={option}
              className="visually-hidden"
              checked={value === option}
              onChange={() => {
                onChange(option)
              }}
            />
            <span>{labels[option]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

interface SettingsDialogProps {
  /** Fonts this computer has; the one in use always shows. */
  fonts: readonly FontFamily[]
  /** The Mac's light or dark appearance right now. */
  systemTheme: () => 'dark' | 'light'
  onClose: () => void
}

/**
 * ⌘,: theme, font, cursor and the code view. Every change shows at once
 * and is saved; there is nothing to confirm.
 */
export function SettingsDialog({ fonts, systemTheme, onClose }: SettingsDialogProps) {
  const t = useMessages()
  const store = useSettingsStore()
  const settings = useStore(store, (state) => state.settings)
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const fontId = useId()
  const sizeId = useId()
  const blinkId = useId()
  const suggestId = useId()
  const suggestHintId = useId()
  const previewId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const change = (patch: SettingsPatch): void => {
    void store
      .getState()
      .change(patch)
      .catch(() => undefined)
  }
  const look = textLookOf(settings)
  const fontChoices = fonts.includes(settings.fontFamily) ? fonts : [...fonts, settings.fontFamily]
  const preview: CSSProperties = {
    fontFamily: look.fontFamily,
    fontSize: `${String(settings.terminalFontSize)}px`,
    lineHeight: look.lineHeight
  }

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <div className={styles.body}>
        <h2 id={titleId} className={styles.title}>
          {t.settingsTitle}
        </h2>

        <section className={styles.section} aria-label={t.appearanceSection}>
          <h3 className={styles.heading}>{t.appearanceSection}</h3>
          <Choice
            name="theme"
            legend={t.themeLabel}
            options={THEME_CHOICES}
            labels={t.themeNames}
            value={themeChoiceOf(settings)}
            onChange={(choice) => {
              void store
                .getState()
                .setThemeChoice(choice, systemTheme())
                .catch(() => undefined)
            }}
          />
        </section>

        <section className={styles.section} aria-label={t.textSection}>
          <h3 className={styles.heading}>{t.textSection}</h3>
          <div className={styles.row}>
            <label htmlFor={fontId} className={styles.rowLabel}>
              {t.fontLabel}
            </label>
            <select
              id={fontId}
              className={styles.select}
              value={settings.fontFamily}
              onChange={(event) => {
                change({ fontFamily: event.target.value as FontFamily })
              }}
            >
              {fontChoices.map((family) => (
                <option key={family} value={family}>
                  {FONT_NAMES[family]}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.row}>
            <label htmlFor={sizeId} className={styles.rowLabel}>
              {t.fontSizeLabel}
            </label>
            <div className={styles.size}>
              <input
                id={sizeId}
                type="range"
                className={styles.range}
                min={TERMINAL_FONT_SIZE.min}
                max={TERMINAL_FONT_SIZE.max}
                step={1}
                value={settings.terminalFontSize}
                onChange={(event) => {
                  change({ terminalFontSize: Number(event.target.value) })
                }}
              />
              <output htmlFor={sizeId} className={styles.value}>
                {settings.terminalFontSize}
              </output>
            </div>
          </div>
          <Choice
            name="line-spacing"
            legend={t.lineSpacingLabel}
            options={LINE_SPACINGS}
            labels={t.lineSpacingNames}
            value={settings.lineSpacing}
            onChange={(lineSpacing) => {
              change({ lineSpacing })
            }}
          />
        </section>

        <section className={styles.section} aria-label={t.cursorSection}>
          <h3 className={styles.heading}>{t.cursorSection}</h3>
          <Choice
            name="cursor-style"
            legend={t.cursorStyleLabel}
            options={CURSOR_STYLES}
            labels={t.cursorStyleNames}
            value={settings.cursorStyle}
            onChange={(cursorStyle) => {
              change({ cursorStyle })
            }}
          />
          <div className={styles.row}>
            <label htmlFor={blinkId} className={styles.rowLabel}>
              {t.cursorBlinkLabel}
            </label>
            <input
              id={blinkId}
              type="checkbox"
              role="switch"
              className={styles.switch}
              checked={settings.cursorBlink}
              onChange={(event) => {
                change({ cursorBlink: event.target.checked })
              }}
            />
          </div>
        </section>

        <div className={styles.previewBox}>
          <span id={previewId} className={styles.heading}>
            {t.previewLabel}
          </span>
          <div className={styles.preview} style={preview} aria-labelledby={previewId}>
            <div>
              <span className={styles.promptPath}>~/meu-app</span> $ npm run dev
            </div>
            <div>
              <span className={styles.promptPath}>~/meu-app</span> $ git status
              <span
                className={styles.cursor}
                data-shape={settings.cursorStyle}
                data-blink={settings.cursorBlink}
                aria-hidden="true"
              />
            </div>
          </div>
        </div>

        <section className={styles.section} aria-label={t.shellSection}>
          <h3 className={styles.heading}>{t.shellSection}</h3>
          <div className={styles.row}>
            <label htmlFor={suggestId} className={styles.rowLabel}>
              {t.shellSuggestionsLabel}
            </label>
            <input
              id={suggestId}
              type="checkbox"
              role="switch"
              className={styles.switch}
              aria-describedby={suggestHintId}
              checked={settings.shellSuggestions}
              onChange={(event) => {
                change({ shellSuggestions: event.target.checked })
              }}
            />
          </div>
          <p id={suggestHintId} className={styles.hint}>
            {t.shellSuggestionsHint}
          </p>
        </section>

        <section className={styles.section} aria-label={t.codeSection}>
          <h3 className={styles.heading}>{t.codeSection}</h3>
          <Choice
            name="diff-layout"
            legend={t.diffLayoutLabel}
            options={DIFF_LAYOUTS}
            labels={t.diffLayoutNames}
            value={settings.diffLayout}
            onChange={(diffLayout) => {
              change({ diffLayout })
            }}
          />
        </section>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.secondary}
            onClick={() => {
              void store
                .getState()
                .resetLook()
                .catch(() => undefined)
            }}
          >
            {t.resetSettings}
          </button>
          <button type="button" className={styles.primary} autoFocus onClick={onClose}>
            {t.closeSettings}
          </button>
        </div>
      </div>
    </dialog>
  )
}
