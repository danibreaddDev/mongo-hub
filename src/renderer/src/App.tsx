import { HashRouter, Navigate, NavLink, Route, Routes } from 'react-router'
import { modules } from './modules'
import { AccountFooter } from './session/Session'

export function App() {
  return (
    <HashRouter>
      <div className="shell">
        <nav className="sidebar" aria-label="Módulos">
          <p className="brand">Mongo Hub</p>
          {modules.map((module) => (
            <section key={module.path} aria-labelledby={`nav-${module.path}`}>
              <h2 id={`nav-${module.path}`}>{module.name}</h2>
              <ul>
                {module.pages.map((page) => (
                  <li key={page.path}>
                    <NavLink to={`/${module.path}/${page.path}`} end>
                      <page.icon size={18} aria-hidden />
                      {page.name}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <AccountFooter />
        </nav>
        <main>
          <Routes>
            {modules.map((module) => (
              <Route key={module.path} path={module.path} element={<module.Layout />}>
                {module.pages.map((page) => (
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
