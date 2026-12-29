import type { ComponentType, ReactElement } from 'react'
import type { LucideIcon } from 'lucide-react'
import { documentsModule } from './documents'
import { healthModule } from './health'
import { moneyModule } from './money'
import { musicModule } from './music'

export interface HubModule {
  path: string
  name: string
  /** Carga los datos del módulo y muestra la página activa con <Outlet />. */
  Layout: ComponentType
  pages: { path: string; name: string; icon: LucideIcon; element: ReactElement }[]
  /** Se mantiene activo en toda la app, también con otro módulo abierto. */
  Background?: ComponentType
  /** Páginas que no salen en el menú, como el detalle de un elemento. */
  details?: { path: string; element: ReactElement }[]
}

/** Para añadir un módulo al hub, regístralo aquí: el menú y las rutas salen de esta lista. */
export const modules: HubModule[] = [musicModule, documentsModule, moneyModule, healthModule]
