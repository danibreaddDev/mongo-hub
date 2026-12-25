import { useEffect, useRef, useState } from 'react'

const MAX_WAIT_MS = 15_000
const MAX_SIDE = 480

/** Un vídeo cada vez: todos leen del mismo cable. */
let queue: Promise<void> = Promise.resolve()

/** Dibuja el primer fotograma y suelta el vídeo, para no seguir leyéndolo. */
function drawFrame(url: string, canvas: HTMLCanvasElement, signal: AbortSignal): Promise<void> {
  const video = document.createElement('video')
  video.muted = true
  video.preload = 'auto'
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('El vídeo no responde')), MAX_WAIT_MS)
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    video.onerror = () => reject(new Error('No se puede leer el vídeo'))
    video.onloadeddata = () => {
      const scale = Math.min(1, MAX_SIDE / Math.max(video.videoWidth, video.videoHeight))
      canvas.width = Math.round(video.videoWidth * scale)
      canvas.height = Math.round(video.videoHeight * scale)
      canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height)
      window.clearTimeout(timer)
      resolve()
    }
    video.src = `${url}?frame`
  }).finally(() => {
    video.onerror = null
    video.removeAttribute('src')
    video.load()
  })
}

/** Primer fotograma de un vídeo del móvil. Solo se lee cuando llega a verse en pantalla. */
export function VideoThumbnail({ url, onError }: { url: string; onError: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const element = canvas.current!
    const abort = new AbortController()
    const load = async () => {
      if (abort.signal.aborted) return
      try {
        await drawFrame(url, element, abort.signal)
        setReady(true)
      } catch {
        if (!abort.signal.aborted) onError()
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry!.isIntersecting) return
      observer.disconnect()
      queue = queue.then(load)
    })
    observer.observe(element)
    return () => {
      abort.abort()
      observer.disconnect()
    }
    // onError cambia en cada render y no debe volver a leer el vídeo.
  }, [url])

  return <canvas ref={canvas} className={ready ? undefined : 'loading'} aria-hidden />
}
