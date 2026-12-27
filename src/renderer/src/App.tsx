import { HashRouter, Navigate, Route, Routes } from 'react-router'
import { ModuleNav } from './components/ModuleNav'
import { modules } from './modules'
import { AccountFooter } from './session/Session'

export function App() {
  return (
    <HashRouter>
      {modules.map(({ path, Background }) => Background && <Background key={path} />)}
      <div className="shell">
        <nav className="sidebar" aria-label="Módulos">
          <p className="brand">Mongo Hub</p>
          {modules.map((module) => (
            <ModuleNav key={module.path} module={module} />
          ))}
          <AccountFooter />
        </nav>
        <main>
          <Routes>
            {modules.map((module) => (
              <Route key={module.path} path={module.path} element={<module.Layout />}>
                {[...module.pages, ...(module.details ?? [])].map((page) => (
                  <Route key={page.path} path={page.path} element={page.element} />
                ))}
              </Route>
            ))}
            <Route
              path="*"
              element={<Navigate to={`/${modules[0]!.path}/${modules[0]!.pages[0]!.path}`} replace />}
            />
          </Routes>
        </main>
      </div>
    </HashRouter>
  )
}
