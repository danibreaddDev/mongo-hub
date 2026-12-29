import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { z } from 'zod'
import { HealthError } from '@shared/health'

interface EntityDialogProps<Schema extends z.ZodObject> {
  title: string
  schema: Schema
  /** Nombre de lo que se va a eliminar; sin él no se ofrece eliminar. */
  removeLabel?: string
  /** Qué más se pierde al eliminar. */
  removeNote?: string
  onSave: (input: z.output<Schema>) => Promise<unknown>
  onRemove?: () => Promise<unknown>
  onClose: () => void
  children: (errors: Record<string, string>) => ReactNode
}

/** Formulario modal con validación, guardado y eliminación con confirmación. */
export function EntityDialog<Schema extends z.ZodObject>({
  title,
  schema,
  removeLabel,
  removeNote,
  onSave,
  onRemove,
  onClose,
  children
}: EntityDialogProps<Schema>) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true)
    setFailure('')
    try {
      await action()
      onClose()
    } catch (error) {
      console.error(error)
      setFailure(error instanceof HealthError ? error.message : message)
      setBusy(false)
    }
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const result = schema.safeParse(Object.fromEntries(new FormData(form)))
    if (!result.success) {
      const found: Record<string, string> = {}
      for (const issue of result.error.issues) found[String(issue.path[0])] ??= issue.message
      setErrors(found)
      const first = [...form.elements].find((field) => (field.getAttribute('name') ?? '') in found)
      if (first instanceof HTMLElement) first.focus()
      return
    }
    setErrors({})
    void run(() => onSave(result.data), 'No se ha podido guardar. Inténtalo de nuevo.')
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
    >
      <form onSubmit={submit} noValidate>
        <h2 id="dialog-title">{title}</h2>
        <div className="fields">{children(errors)}</div>
        {failure && (
          <p className="failure" role="alert">
            {failure}
          </p>
        )}
        {confirming && onRemove ? (
          <footer>
            <p>
              ¿Eliminar «{removeLabel}»? {removeNote} No se puede deshacer.
            </p>
            <button type="button" autoFocus disabled={busy} onClick={() => setConfirming(false)}>
              Conservar
            </button>
            <button
              type="button"
              className="danger"
              disabled={busy}
              onClick={() => void run(onRemove, 'No se ha podido eliminar. Inténtalo de nuevo.')}
            >
              Eliminar
            </button>
          </footer>
        ) : (
          <footer>
            {onRemove && (
              <button type="button" className="danger-text" onClick={() => setConfirming(true)}>
                Eliminar
              </button>
            )}
            <span className="spacer" />
            <button type="button" disabled={busy} onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="primary" disabled={busy}>
              Guardar
            </button>
          </footer>
        )}
      </form>
    </dialog>
  )
}
