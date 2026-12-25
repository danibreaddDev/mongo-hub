import { EVENT_TYPE_LABELS, eventSchema, type MusicEvent } from '@shared/music'
import { EntityDialog } from '../../components/EntityDialog'
import { NotesField, RatingField, SelectField, TextField } from '../../components/Field'
import { useMusic } from './MusicLayout'
import { eventMedia, musicRepository } from './repository'

export function EventDialog({ event, onClose }: { event?: MusicEvent; onClose: () => void }) {
  const { reload } = useMusic()

  return (
    <EntityDialog
      title={event ? 'Editar evento' : 'Añadir evento'}
      schema={eventSchema}
      removeLabel={event?.name}
      removeNote={eventMedia ? 'También se borrarán sus fotos y vídeos de la nube.' : undefined}
      onSave={async (input) => {
        if (event) await musicRepository.events.update(event.id, input)
        else await musicRepository.events.create(input)
        await reload()
      }}
      onRemove={
        event &&
        (async () => {
          // Primero los archivos: si falla, el evento sigue ahí para reintentarlo.
          await eventMedia?.removeAll(event.id)
          await musicRepository.events.remove(event.id)
          await reload()
        })
      }
      onClose={onClose}
    >
      {(errors) => (
        <>
          <TextField label="Nombre" name="name" value={event?.name} errors={errors} wide />
          <SelectField
            label="Tipo"
            name="type"
            value={event?.type ?? 'concert'}
            options={EVENT_TYPE_LABELS}
            errors={errors}
            wide
          />
          <TextField label="Fecha" name="date" type="date" value={event?.date} errors={errors} />
          <TextField
            label="Último día, si dura varios"
            name="endDate"
            type="date"
            value={event?.endDate}
            errors={errors}
          />
          <TextField
            label="Artistas"
            name="artists"
            placeholder="Separados por comas"
            value={event?.artists}
            errors={errors}
            wide
          />
          <TextField label="Sala o recinto" name="venue" value={event?.venue} errors={errors} />
          <TextField label="Ciudad" name="city" value={event?.city} errors={errors} />
          <TextField
            label="Precio (€)"
            name="price"
            inputMode="decimal"
            value={event?.price?.toString().replace('.', ',')}
            errors={errors}
          />
          <RatingField label="Valoración" name="rating" value={event?.rating} errors={errors} />
          <NotesField label="Notas" name="notes" value={event?.notes} errors={errors} wide />
        </>
      )}
    </EntityDialog>
  )
}
