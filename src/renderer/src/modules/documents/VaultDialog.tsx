import { Dices, Eye, EyeOff } from 'lucide-react'
import { useRef, useState } from 'react'
import { vaultEntrySchema, type VaultEntry, type VaultStore } from '@shared/vault'
import { EntityDialog } from '../../components/EntityDialog'
import { NotesField, TextField } from '../../components/Field'
import { generatePassword } from './vault-crypto'

export function VaultDialog({
  store,
  entry,
  onSaved,
  onClose
}: {
  store: VaultStore
  entry?: VaultEntry
  onSaved: () => Promise<void>
  onClose: () => void
}) {
  return (
    <EntityDialog
      title={entry ? 'Editar contraseña' : 'Añadir contraseña'}
      schema={vaultEntrySchema}
      removeLabel={entry?.name}
      onSave={async (input) => {
        if (entry) await store.update(entry.id, input)
        else await store.create(input)
        await onSaved()
      }}
      onRemove={
        entry &&
        (async () => {
          await store.remove(entry.id)
          await onSaved()
        })
      }
      onClose={onClose}
    >
      {(errors) => (
        <>
          <TextField label="Sitio o servicio" name="name" value={entry?.name} errors={errors} />
          <TextField label="Web" name="url" value={entry?.url} errors={errors} />
          <TextField
            label="Usuario o correo"
            name="username"
            value={entry?.username}
            errors={errors}
            wide
          />
          <PasswordField value={entry?.password} error={errors.password} />
          <NotesField label="Notas" name="notes" value={entry?.notes} errors={errors} wide />
        </>
      )}
    </EntityDialog>
  )
}

function PasswordField({ value, error }: { value?: string; error?: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [visible, setVisible] = useState(false)

  return (
    <div className="field wide">
      <label htmlFor="password">Contraseña</label>
      <div className="cover-row">
        <input
          ref={input}
          id="password"
          name="password"
          type={visible ? 'text' : 'password'}
          defaultValue={value}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={!!error}
          aria-describedby={error && 'password-error'}
        />
        <button
          type="button"
          aria-label={visible ? 'Ocultar contraseña' : 'Ver contraseña'}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
        </button>
        <button
          type="button"
          onClick={() => {
            input.current!.value = generatePassword()
            setVisible(true)
          }}
        >
          <Dices size={18} aria-hidden /> Generar
        </button>
      </div>
      {error && (
        <p className="field-error" id="password-error">
          {error}
        </p>
      )}
    </div>
  )
}
