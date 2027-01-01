import { Disc, Disc3, House, Library, Ticket } from 'lucide-react'
import type { HubModule } from '..'
import { AlbumsPage } from './AlbumsPage'
import { EventPage } from './EventPage'
import { EventsPage } from './EventsPage'
import { MusicLayout } from './MusicLayout'
import { loadMusicNotices } from './notices'
import { OverviewPage } from './OverviewPage'

export const musicModule: HubModule = {
  path: 'musica',
  name: 'Música',
  Layout: MusicLayout,
  notices: { load: loadMusicNotices },
  pages: [
    { path: 'resumen', name: 'Resumen', icon: House, element: <OverviewPage /> },
    {
      path: 'coleccion',
      name: 'Colección',
      icon: Library,
      element: <AlbumsPage key="all" title="Colección" noun="disco" />
    },
    {
      path: 'vinilos',
      name: 'Vinilos',
      icon: Disc3,
      element: <AlbumsPage key="vinyl" title="Vinilos" noun="vinilo" format="vinyl" />
    },
    {
      path: 'cds',
      name: 'CDs',
      icon: Disc,
      element: <AlbumsPage key="cd" title="CDs" noun="CD" format="cd" />
    },
    { path: 'eventos', name: 'Eventos', icon: Ticket, element: <EventsPage /> }
  ],
  details: [{ path: 'eventos/:id', element: <EventPage /> }]
}
