import '@fontsource-variable/jetbrains-mono/wght.css'
import './styles/global.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { getMessages } from './i18n/messages'
import { createSettingsStore } from './state/settings'
import { SettingsProvider } from './state/SettingsProvider'
import { applyTheme } from './theme/apply-theme'

async function bootstrap(): Promise<void> {
  const root = document.getElementById('root')
  if (!root) throw new Error('Missing #root element')
  document.documentElement.lang = navigator.language

  try {
    // Load settings before the first paint so the saved theme shows at once.
    const settings = await window.meuTerminal.settings.get()
    applyTheme(settings.theme)
    const store = createSettingsStore(settings)

    createRoot(root).render(
      <StrictMode>
        <SettingsProvider store={store}>
          <App />
        </SettingsProvider>
      </StrictMode>
    )
  } catch (error) {
    console.error(error)
    root.textContent = getMessages().loadError
  }
}

void bootstrap()
