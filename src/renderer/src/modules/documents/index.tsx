import { Car, Files, IdCard, KeyRound } from 'lucide-react'
import type { HubModule } from '..'
import { DocumentsLayout } from './DocumentsLayout'
import { FilesPage } from './FilesPage'
import { loadDocumentNotices } from './notices'
import { PersonalPage } from './PersonalPage'
import { VaultPage } from './VaultPage'
import { VehiclesPage } from './VehiclesPage'

export const documentsModule: HubModule = {
  path: 'documentacion',
  name: 'Documentación',
  Layout: DocumentsLayout,
  notices: { load: loadDocumentNotices },
  pages: [
    { path: 'datos-personales', name: 'Datos personales', icon: IdCard, element: <PersonalPage /> },
    { path: 'vehiculos', name: 'Vehículos', icon: Car, element: <VehiclesPage /> },
    { path: 'archivos', name: 'Archivos', icon: Files, element: <FilesPage /> },
    { path: 'contrasenas', name: 'Contraseñas', icon: KeyRound, element: <VaultPage /> }
  ]
}
