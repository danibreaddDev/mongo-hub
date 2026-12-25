import { useEffect, useState } from 'react'
import { useSession } from '../../session/Session'
import { supabase } from '../../session/supabase'
import { importLocalMusic } from './import-local'
import { useMusic } from './MusicLayout'
import { localMusic, musicRepository } from './repository'

/** Ofrece una sola vez por usuario subir la colección que ya estaba en este equipo. */
export function LocalImport() {
  const { reload } = useMusic()
  const userId = useSession()?.user.id
  const doneKey = `music-import-done:${userId}`
  const [count, setCount] = useState(0)
  const [status, setStatus] = useState<'idle' | 'busy' | 'failed'>('idle')

  useEffect(() => {
    if (!userId || localStorage.getItem(doneKey)) return
    Promise.all([localMusic.albums.list(), localMusic.events.list()])
      .then(([albums, events]) => setCount(albums.length + events.length))
      .catch(console.error)
  }, [userId, doneKey])

  if (!supabase || count === 0) return null

  const finish = () => {
    localStorage.setItem(doneKey, '1')
    setCount(0)
  }
  const run = async () => {
    setStatus('busy')
    try {
      await importLocalMusic(supabase!, localMusic, musicRepository)
      await reload()
      finish()
    } catch (error) {
      console.error(error)
      setStatus('failed')
    }
  }

  return (
    <div className="notice">
      <p role="status">
        {status === 'failed'
          ? 'La copia no se ha completado. Tus datos siguen en este equipo; puedes repetirla sin duplicar nada.'
          : `Hay ${count} ${count === 1 ? 'elemento guardado' : 'elementos guardados'} solo en este equipo.`}
      </p>
      <button disabled={status === 'busy'} onClick={finish}>
        No copiar
      </button>
      <button className="primary" disabled={status === 'busy'} onClick={() => void run()}>
        {status === 'busy' ? 'Copiando…' : 'Copiar a mi cuenta'}
      </button>
    </div>
  )
}
