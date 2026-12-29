import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { localDate } from '@shared/event-dates'
import { CHECK_INS, checkInKinds, pendingCheckIns } from '@shared/health'
import { healthRepository } from './repository'

const CHECK_EVERY = 60 * 60 * 1000
const STORAGE_KEY = 'health-notice'

/** Notificación del sistema con las revisiones de los lunes sin rellenar, una vez al día. */
export function HealthNotifier() {
  const navigate = useNavigate()

  useEffect(() => {
    let stopped = false

    const check = async () => {
      if (localStorage.getItem(STORAGE_KEY) === localDate()) return
      if ((await healthRepository.status()) !== 'connected') return
      const pending = pendingCheckIns(await healthRepository.checkIns(), localDate())
      const kinds = checkInKinds.filter((kind) => pending.some((item) => item.kinds.includes(kind)))
      if (stopped || kinds.length === 0) return
      localStorage.setItem(STORAGE_KEY, localDate())
      const notification = new Notification('Tienes revisiones de Salud sin rellenar', {
        body: kinds.map((kind) => CHECK_INS[kind].label).join(', '),
        tag: STORAGE_KEY
      })
      notification.onclick = () => {
        window.focus()
        void navigate(`/salud/${CHECK_INS[kinds[0]!].page}`)
      }
    }

    // Si falla, se vuelve a intentar en la siguiente comprobación.
    const run = () => void check().catch(console.error)
    run()
    const timer = setInterval(run, CHECK_EVERY)
    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [navigate])

  return null
}
