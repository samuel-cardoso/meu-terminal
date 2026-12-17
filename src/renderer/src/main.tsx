import '@fontsource-variable/jetbrains-mono/wght.css'
import './styles/global.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { getMessages } from './i18n/messages'
import { autoSaveProjects, createProjectsStore } from './state/projects'
import { ProjectsContext } from './state/projects-context'
import { createSettingsStore } from './state/settings'
import { SettingsProvider } from './state/SettingsProvider'
import { applyTheme } from './theme/apply-theme'

async function bootstrap(): Promise<void> {
  const root = document.getElementById('root')
  if (!root) throw new Error('Missing #root element')
  document.documentElement.lang = navigator.language

  try {
    // Load settings before the first paint so the saved theme shows at once.
    const api = window.meuTerminal
    const [settings, saved] = await Promise.all([api.settings.get(), api.projects.get()])
    applyTheme(settings.theme)
    const store = createSettingsStore(settings)
    const projects = createProjectsStore(saved.state, saved.homeDir)
    autoSaveProjects(projects, (state) => api.projects.save(state))

    createRoot(root).render(
      <StrictMode>
        <SettingsProvider store={store}>
          <ProjectsContext value={projects}>
            <App />
          </ProjectsContext>
        </SettingsProvider>
      </StrictMode>
    )
  } catch (error) {
    console.error(error)
    root.textContent = getMessages().loadError
  }
}

void bootstrap()
