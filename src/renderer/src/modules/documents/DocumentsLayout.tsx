import { useCallback, useEffect, useState } from 'react'
import { Outlet, useLocation, useOutletContext } from 'react-router'
import type { DocumentFiles, HealthCard, Identity, PersonalRecord, Vehicle } from '@shared/documents'
import { supabase } from '../../session/supabase'
import { documentFiles, documentsRepository } from './repository'

interface PersonalData {
  identity: Identity | null
  healthCard: HealthCard | null
  vehicles: Vehicle[]
  records: PersonalRecord[]
}

interface DocumentsData extends PersonalData {
  files: DocumentFiles
  /** Vuelve a leer los datos después de guardar o eliminar. */
  reload: () => Promise<void>
  reloadFiles: () => Promise<void>
}

export const useDocuments = () => useOutletContext<DocumentsData>()

/** Páginas que no usan estos datos: funcionan aunque no se puedan leer. */
const INDEPENDENT_PAGES = ['/documentacion/archivos', '/documentacion/contrasenas']
const NO_DATA: PersonalData = { identity: null, healthCard: null, vehicles: [], records: [] }

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'es')

const failureMessage = (error: unknown): string => {
  // Falta una tabla o una columna: hay alguna migración sin ejecutar.
  if (['PGRST205', '42703'].includes((error as { code?: string } | null)?.code ?? '')) {
    return 'Supabase no está al día. Ejecuta en su SQL Editor los archivos nuevos de supabase/migrations y reinténtalo.'
  }
  return supabase
    ? 'Comprueba tu conexión a internet y vuelve a intentarlo.'
    : 'Prueba a cargarla otra vez.'
}

export function DocumentsLayout() {
  const [data, setData] = useState<PersonalData>()
  const [files, setFiles] = useState<DocumentFiles>()
  const [failure, setFailure] = useState('')
  const independent = INDEPENDENT_PAGES.includes(useLocation().pathname)

  const reloadFiles = useCallback(async () => setFiles(await documentFiles.list()), [])

  const load = useCallback(async () => {
    const [identities, healthCards, vehicles, records] = await Promise.all([
      documentsRepository.identities.list(),
      documentsRepository.healthCards.list(),
      documentsRepository.vehicles.list(),
      documentsRepository.records.list(),
      reloadFiles()
    ])
    setData({
      identity: identities[0] ?? null,
      healthCard: healthCards[0] ?? null,
      vehicles: vehicles.sort(byName),
      records: records.sort(byName)
    })
    setFailure('')
  }, [reloadFiles])

  const reload = useCallback(async () => {
    try {
      await load()
    } catch (error) {
      console.error(error)
      setFailure(failureMessage(error))
    }
  }, [load])

  useEffect(() => {
    void reload()
    // Al volver a la ventana puede haber documentos o datos nuevos, también de otro equipo.
    // Si falla, se conserva lo que hay en pantalla: puede haber un formulario a medias.
    const refresh = () => void load().catch(console.error)
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [reload, load])

  if (failure && !(independent && files)) {
    return (
      <div className="empty" role="alert">
        <h1>No se ha podido leer tu documentación</h1>
        <p>{failure}</p>
        <button className="primary" onClick={() => void reload()}>
          Reintentar
        </button>
      </div>
    )
  }
  if (!files || !(data || independent)) return null
  return (
    <Outlet
      context={{ ...(data ?? NO_DATA), files, reload, reloadFiles } satisfies DocumentsData}
    />
  )
}
