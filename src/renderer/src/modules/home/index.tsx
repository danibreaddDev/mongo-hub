import { House } from 'lucide-react'
import { Outlet } from 'react-router'
import type { HubModule } from '..'
import { HomePage } from './HomePage'

/** Reúne los avisos de los demás módulos. No guarda datos propios. */
export const createHomeModule = (sections: HubModule[]): HubModule => ({
  path: 'inicio',
  name: 'Inicio',
  Layout: Outlet,
  pages: [
    { path: 'avisos', name: 'Inicio', icon: House, element: <HomePage sections={sections} /> }
  ]
})
