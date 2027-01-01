import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { NavLink, useLocation } from 'react-router'
import type { HubModule } from '../modules'

/** Pestañas de un módulo en el menú. Se pueden ocultar, y se recuerda al volver a abrir la app. */
export function ModuleNav({ module }: { module: HubModule }) {
  const storageKey = `nav-collapsed:${module.path}`
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(storageKey) === '1')
  const active = useLocation().pathname.startsWith(`/${module.path}/`)
  const listId = `nav-${module.path}`

  const toggle = () => {
    if (collapsed) localStorage.removeItem(storageKey)
    else localStorage.setItem(storageKey, '1')
    setCollapsed(!collapsed)
  }

  const links = module.pages.map((page) => (
    <li key={page.path}>
      <NavLink to={`/${module.path}/${page.path}`}>
        <page.icon size={18} aria-hidden />
        {page.name}
      </NavLink>
    </li>
  ))

  // Con una sola página no hay nada que plegar.
  if (links.length === 1) {
    return (
      <section>
        <ul>{links}</ul>
      </section>
    )
  }
  return (
    <section>
      <h2>
        <button
          className={collapsed && active ? 'active' : undefined}
          aria-expanded={!collapsed}
          aria-controls={listId}
          onClick={toggle}
        >
          {module.name}
          <ChevronDown size={16} aria-hidden />
        </button>
      </h2>
      <ul id={listId} hidden={collapsed}>
        {links}
      </ul>
    </section>
  )
}
