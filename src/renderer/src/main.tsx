import '@fontsource-variable/jetbrains-mono/wght.css'
import './styles/global.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { EMPTY_SAVED_SESSION } from '@shared/session'
import { App } from './App'
import { getMessages } from './i18n/messages'
import { autoSaveProjects, createProjectsStore } from './state/projects'
import { ProjectsContext } from './state/projects-context'
import { createSettingsStore } from './state/settings'
import { SettingsProvider } from './state/SettingsProvider'
import { applyAppearance } from './theme/apply-theme'

async function bootstrap(): Promise<void> {
  const root = document.getElementById('root')
  if (!root) throw new Error('Missing #root element')
  document.documentElement.lang = navigator.language

  try {
    // Load settings before the first paint so the saved theme shows at once.
    const api = window.meuTerminal
    const [loaded, saved, session] = await Promise.all([
      api.settings.get(),
      api.projects.get(),
      api.session.get().catch(() => EMPTY_SAVED_SESSION)
    ])
    // The app always opens as it was left: the saved session's panels and
    // project come back too.
    const opening = session.session
    const settings = opening
      ? await api.settings
          .update({ sidebarOpen: opening.panels.sidebar, filesOpen: opening.panels.files })
          .catch(() => loaded)
      : loaded
    applyAppearance(settings)
    const store = createSettingsStore(settings)
    const state = opening
      ? {
          ...saved.state,
          activeProjectId: saved.state.projects.some(
            (project) => project.id === opening.activeProjectId
          )
            ? opening.activeProjectId
            : // With the home folder off the list, a project stays on screen.
              saved.state.homeHidden
              ? saved.state.activeProjectId
              : null
        }
      : saved.state
    const projects = createProjectsStore(state, saved.homeDir)
    autoSaveProjects(projects, (state) => api.projects.save(state))

    createRoot(root).render(
      <StrictMode>
        <SettingsProvider store={store}>
          <ProjectsContext value={projects}>
            <App savedSession={session} />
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
