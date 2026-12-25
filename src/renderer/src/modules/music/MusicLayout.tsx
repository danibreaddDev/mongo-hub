import { useCallback, useEffect, useState } from 'react'
import { Outlet, useOutletContext } from 'react-router'
import type { Album, MusicEvent } from '@shared/music'
import { supabase } from '../../session/supabase'
import { musicRepository } from './repository'

interface MusicData {
  albums: Album[]
  events: MusicEvent[]
  /** Vuelve a leer los datos después de guardar o eliminar. */
  reload: () => Promise<void>
}

export const useMusic = () => useOutletContext<MusicData>()

export function MusicLayout() {
  const [data, setData] = useState<Omit<MusicData, 'reload'> | null>(null)
  const [failed, setFailed] = useState(false)

  const reload = useCallback(async () => {
    try {
      const [albums, events] = await Promise.all([
        musicRepository.albums.list(),
        musicRepository.events.list()
      ])
      setData({
        albums,
        events: events.sort((a, b) => b.date.localeCompare(a.date))
      })
      setFailed(false)
    } catch (error) {
      console.error(error)
      setFailed(true)
    }
  }, [])

  useEffect(() => void reload(), [reload])

  if (failed) {
    return (
      <div className="empty" role="alert">
        <h1>No se ha podido leer tu música</h1>
        <p>
          Tus datos siguen guardados.{' '}
          {supabase ? 'Comprueba tu conexión a internet y vuelve a intentarlo.' : 'Prueba a cargarlos otra vez.'}
        </p>
        <button className="primary" onClick={() => void reload()}>
          Reintentar
        </button>
      </div>
    )
  }
  if (!data) return null
  return <Outlet context={{ ...data, reload } satisfies MusicData} />
}
