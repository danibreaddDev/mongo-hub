import type { InputHTMLAttributes, ReactNode } from 'react'

interface BaseProps {
  label: string
  name: string
  errors: Record<string, string>
  wide?: boolean
}

const describe = (name: string, error?: string) =>
  error ? { 'aria-invalid': true, 'aria-describedby': `${name}-error` } : {}

function FieldShell({ label, name, errors, wide, children }: BaseProps & { children: ReactNode }) {
  return (
    <div className={wide ? 'field wide' : 'field'}>
      <label htmlFor={name}>{label}</label>
      {children}
      {errors[name] && (
        <p className="field-error" id={`${name}-error`}>
          {errors[name]}
        </p>
      )}
    </div>
  )
}

type TextFieldProps = BaseProps & {
  value?: string | number | null
} & Pick<InputHTMLAttributes<HTMLInputElement>, 'type' | 'inputMode' | 'placeholder' | 'list'>

export function TextField({ value, label, name, errors, wide, ...input }: TextFieldProps) {
  return (
    <FieldShell {...{ label, name, errors, wide }}>
      <input
        id={name}
        name={name}
        defaultValue={value ?? ''}
        autoComplete="off"
        {...input}
        {...describe(name, errors[name])}
      />
    </FieldShell>
  )
}

export function NotesField({ value, ...base }: BaseProps & { value?: string | null }) {
  return (
    <FieldShell {...base}>
      <textarea
        id={base.name}
        name={base.name}
        rows={3}
        defaultValue={value ?? ''}
        {...describe(base.name, base.errors[base.name])}
      />
    </FieldShell>
  )
}

export function SelectField({
  value,
  options,
  ...base
}: BaseProps & { value?: string | number | null; options: Record<string, string> }) {
  return (
    <FieldShell {...base}>
      <select
        id={base.name}
        name={base.name}
        defaultValue={value ?? ''}
        {...describe(base.name, base.errors[base.name])}
      >
        {Object.entries(options).map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </FieldShell>
  )
}

export function RatingField(props: BaseProps & { value?: number | null }) {
  return (
    <SelectField
      {...props}
      options={{ '': 'Sin valorar', 1: '1 de 5', 2: '2 de 5', 3: '3 de 5', 4: '4 de 5', 5: '5 de 5' }}
    />
  )
}
