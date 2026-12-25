import { Check, Maximize2, Play } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { isFromEvent } from '@shared/event-dates'
import type { MusicEvent, PhoneFile, PhoneFolder } from '@shared/music'
import { Thumbnail, Viewer } from './MediaGallery'
import { phone } from './repository'

/** Las miniaturas se piden al móvil de una en una: se muestran por tandas. */
const PAGE_SIZE = 120

const dayFormat = new Intl.DateTimeFormat('es', { dateStyle: 'full', timeZone: 'UTC' })

const rangeFormat = new Intl.DateTimeFormat('es', { dateStyle: 'long', timeZone: 'UTC' })

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

interface CopyStatus {
  running: boolean
  total: number
  done: number
  copied: number
  repeated: number
  failed: string[]
}

interface PhonePickerProps {
  device: PhoneFolder
  event: MusicEvent
  onClose: () => void
}

export function PhonePicker({ device, event, onClose }: PhonePickerProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const cancelled = useRef(false)
  const [folders, setFolders] = useState<PhoneFolder[] | null>(null)
  const [folderId, setFolderId] = useState('')
  const [files, setFiles] = useState<PhoneFile[] | null>(null)
  const [readCount, setReadCount] = useState(0)
  const [failed, setFailed] = useState(false)
  const [allDates, setAllDates] = useState(false)
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [status, setStatus] = useState<CopyStatus | null>(null)
  const running = status?.running ?? false

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => {
      cancelled.current = true
      element?.close()
    }
  }, [])

  const loadFolders = useCallback(async () => {
    setFailed(false)
    setFolders(null)
    try {
      const found = await phone.folders(device.id)
      setFolders(found)
      // La carpeta de la cámara, si la hay, es la que casi siempre interesa.
      const camera = found.find((folder) => /\/ (camera|cámara)$/i.test(folder.name))
      setFolderId((camera ?? found[0])?.id ?? '')
    } catch (error) {
      console.error(error)
      setFailed(true)
    }
  }, [device.id])

  useEffect(() => void loadFolders(), [loadFolders])

  useEffect(() => {
    if (!folderId) return
    let current = true
    setFailed(false)
    setFiles(null)
    setReadCount(0)
    setSelected(new Set())
    setLimit(PAGE_SIZE)
    phone.files(folderId, (count) => current && setReadCount(count)).then(
      (found) => current && setFiles(found),
      (error) => {
        console.error(error)
        if (current) setFailed(true)
      }
    )
    return () => {
      current = false
    }
  }, [folderId])

  const ofEvent = (files ?? []).filter((file) => isFromEvent(file, event))
  const filtered = allDates ? (files ?? []) : ofEvent
  const eventRange = rangeFormat.formatRange(
    new Date(event.date),
    new Date(event.endDate ?? event.date)
  )
  const visible = filtered.slice(0, limit)
  const previewIndex = visible.findIndex((file) => file.id === previewId)
  const preview = visible[previewIndex]
  const days = [...new Set(visible.map((file) => file.date))]

  const toggle = (ids: string[], select: boolean) =>
    setSelected((previous) => {
      const next = new Set(previous)
      for (const id of ids) {
        if (select) next.add(id)
        else next.delete(id)
      }
      return next
    })

  const copy = async () => {
    const chosen = files!.filter((file) => selected.has(file.id))
    const progress: CopyStatus = {
      running: true,
      total: chosen.length,
      done: 0,
      copied: 0,
      repeated: 0,
      failed: []
    }
    const pending = new Set(selected)
    cancelled.current = false
    setStatus({ ...progress })
    for (const file of chosen) {
      if (cancelled.current) break
      try {
        if (await phone.importFile(file.id, event.name, event.date)) progress.copied++
        else progress.repeated++
        pending.delete(file.id)
      } catch (error) {
        console.error(error)
        progress.failed.push(file.name)
      }
      progress.done++
      setStatus({ ...progress, failed: [...progress.failed] })
    }
    // Lo que no se ha copiado sigue seleccionado, para poder repetirlo.
    setSelected(pending)
    setStatus({ ...progress, running: false })
  }

  return (
    <>
      <dialog
        ref={dialog}
        className="picker"
        aria-labelledby="picker-title"
        onCancel={(cancel) => {
          cancel.preventDefault()
          if (!running) onClose()
        }}
      >
        <header>
          <h2 id="picker-title">Fotos y vídeos de {device.name}</h2>
          <p className="hint">
            {allDates ? 'Todas las fechas' : `Solo del evento: ${eventRange}`}
          </p>
          {folders && folders.length > 0 && (
            <div className="toolbar">
              <select
                aria-label="Carpeta del móvil"
                value={folderId}
                disabled={running}
                onChange={(change) => setFolderId(change.target.value)}
              >
                {folders.map((folder) => (
                  <option key={folder.id} value={folder.id}>
                    {folder.name}
                  </option>
                ))}
              </select>
              {files && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={allDates}
                    disabled={running}
                    onChange={(change) => {
                      setAllDates(change.target.checked)
                      setLimit(PAGE_SIZE)
                      setSelected(new Set())
                    }}
                  />
                  Ver todas las fechas ({files.length})
                </label>
              )}
            </div>
          )}
        </header>

        <div className="picker-body">
          {failed ? (
            <div role="alert">
              <p>No se ha podido leer el móvil. Comprueba que sigue conectado y desbloqueado.</p>
              <button
                className="link"
                onClick={() => {
                  setFolderId('')
                  void loadFolders()
                }}
              >
                Reintentar
              </button>
            </div>
          ) : folders?.length === 0 ? (
            <div role="alert">
              <p>
                No se ven las fotos. Desbloquea el móvil y, en el aviso de conexión USB, permite el
                acceso o elige «Transferir archivos».
              </p>
              <button className="link" onClick={() => void loadFolders()}>
                Reintentar
              </button>
            </div>
          ) : !files ? (
            <p className="hint" role="status">
              Leyendo las fotos del móvil… {readCount > 0 && `${readCount} archivos.`} La primera vez
              tras conectarlo es más lento.
            </p>
          ) : files.length === 0 ? (
            <p className="hint">No hay fotos ni vídeos en esta carpeta.</p>
          ) : filtered.length === 0 ? (
            <p className="hint">
              En esta carpeta no hay nada del evento ({eventRange}). Prueba con otra o marca «Ver todas
              las fechas».
            </p>
          ) : (
            <>
              {days.map((day) => {
                const ofDay = visible.filter((file) => file.date === day)
                const all = ofDay.every((file) => selected.has(file.id))
                return (
                  <section key={day}>
                    <div className="day">
                      <h3>{day ? dayFormat.format(new Date(day)) : 'Sin fecha'}</h3>
                      <button
                        className="link"
                        disabled={running}
                        onClick={() => toggle(ofDay.map((file) => file.id), !all)}
                      >
                        {all ? 'Quitar todas' : 'Seleccionar todas'}
                      </button>
                    </div>
                    <ul className="gallery">
                      {ofDay.map((file) => (
                        <li key={file.id}>
                          <button
                            title={file.name}
                            aria-label={file.name}
                            aria-pressed={selected.has(file.id)}
                            disabled={running}
                            onClick={() => toggle([file.id], !selected.has(file.id))}
                          >
                            <Thumbnail
                              url={file.thumbnailUrl}
                              name={file.name}
                              videoUrl={file.kind === 'video' ? file.url : undefined}
                            />
                            {selected.has(file.id) && (
                              <span className="tick">
                                <Check size={18} aria-hidden />
                              </span>
                            )}
                          </button>
                          <button
                            className="play"
                            aria-label={`${file.kind === 'video' ? 'Reproducir' : 'Ampliar'} ${file.name}`}
                            disabled={running}
                            onClick={() => setPreviewId(file.id)}
                          >
                            {file.kind === 'video' ? (
                              <Play size={18} aria-hidden />
                            ) : (
                              <Maximize2 size={16} aria-hidden />
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )
              })}
              {filtered.length > limit && (
                <button className="secondary" onClick={() => setLimit(limit + PAGE_SIZE)}>
                  Mostrar más ({filtered.length - limit})
                </button>
              )}
            </>
          )}
        </div>

        <footer>
          <div className="spacer" role="status">
            {status && <CopySummary status={status} />}
            {!running && selected.size > 0 && (
              <p>{plural(selected.size, 'seleccionada', 'seleccionadas')}</p>
            )}
          </div>
          {running ? (
            <button type="button" onClick={() => (cancelled.current = true)}>
              Detener
            </button>
          ) : (
            <>
              <button type="button" onClick={onClose}>
                Cerrar
              </button>
              <button
                type="button"
                className="primary"
                disabled={selected.size === 0}
                onClick={() => void copy()}
              >
                Copiar al evento
              </button>
            </>
          )}
        </footer>
      </dialog>
      {preview && (
        <Viewer
          items={visible}
          index={previewIndex}
          onMove={(next) => setPreviewId(visible[next]!.id)}
          onClose={() => setPreviewId(null)}
          action={
            <button
              type="button"
              className={selected.has(preview.id) ? undefined : 'primary'}
              onClick={() => toggle([preview.id], !selected.has(preview.id))}
            >
              {selected.has(preview.id) ? 'Quitar de la selección' : 'Seleccionar'}
            </button>
          }
        />
      )}
    </>
  )
}

function CopySummary({ status }: { status: CopyStatus }) {
  const { running, total, done, copied, repeated, failed } = status
  if (running) {
    return (
      <>
        <p>
          Copiando {done + 1} de {total}. No desconectes el móvil.
        </p>
        <progress aria-label="Avance de la copia" value={done} max={total} />
      </>
    )
  }
  return (
    <>
      <p>
        {plural(copied, 'archivo copiado', 'archivos copiados')} al evento.
        {repeated > 0 && ` ${repeated} ya ${repeated === 1 ? 'estaba' : 'estaban'}.`}
      </p>
      {failed.length > 0 && (
        <p className="field-error">No se han podido copiar: {failed.join(', ')}</p>
      )}
    </>
  )
}
