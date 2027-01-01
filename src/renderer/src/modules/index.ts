import type { ComponentType, ReactElement } from 'react'
import type { LucideIcon } from 'lucide-react'
import type { Notice } from '@shared/notices'
import { documentsModule } from './documents'
import { healthModule } from './health'
import { createHomeModule } from './home'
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
  /** Lo que hay que atender, para la página de inicio. */
  notices?: {
    load: () => Promise<Notice[]>
    /** Evento de la ventana tras el que hay que volver a leerlo. */
    event?: string
  }
  /** Páginas que no salen en el menú, como el detalle de un elemento. */
  details?: { path: string; element: ReactElement }[]
}

/** Para añadir un módulo al hub, regístralo aquí: el menú, las rutas y los avisos salen de esta lista. */
const sections: HubModule[] = [musicModule, documentsModule, moneyModule, healthModule]

/** El primero es el que se abre al arrancar. */
export const modules: HubModule[] = [createHomeModule(sections), ...sections]
