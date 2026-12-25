import { albumSchema, FORMAT_LABELS, type Album, type Format } from '@shared/music'
import { EntityDialog } from '../../components/EntityDialog'
import { NotesField, RatingField, SelectField, TextField } from '../../components/Field'
import { useMusic } from './MusicLayout'
import { musicRepository } from './repository'

interface AlbumDialogProps {
  album?: Album
  defaultFormat?: Format
  onClose: () => void
}

export function AlbumDialog({ album, defaultFormat = 'vinyl', onClose }: AlbumDialogProps) {
  const { reload } = useMusic()

  return (
    <EntityDialog
      title={album ? 'Editar disco' : 'Añadir disco'}
      schema={albumSchema}
      removeLabel={album?.title}
      onSave={async (input) => {
        if (album) await musicRepository.albums.update(album.id, input)
        else await musicRepository.albums.create(input)
        await reload()
      }}
      onRemove={
        album &&
        (async () => {
          await musicRepository.albums.remove(album.id)
          await reload()
        })
      }
      onClose={onClose}
    >
      {(errors) => (
        <>
          <TextField label="Título" name="title" value={album?.title} errors={errors} wide />
          <TextField label="Artista" name="artist" value={album?.artist} errors={errors} wide />
          <SelectField
            label="Formato"
            name="format"
            value={album?.format ?? defaultFormat}
            options={FORMAT_LABELS}
            errors={errors}
          />
          <TextField label="Año" name="year" inputMode="numeric" value={album?.year} errors={errors} />
          <TextField label="Género" name="genre" value={album?.genre} errors={errors} />
          <TextField label="Sello" name="label" value={album?.label} errors={errors} />
          <TextField
            label="Estado"
            name="condition"
            placeholder="Nuevo, VG+, con marcas…"
            value={album?.condition}
            errors={errors}
          />
          <RatingField label="Valoración" name="rating" value={album?.rating} errors={errors} />
          <TextField
            label="Fecha de compra"
            name="purchaseDate"
            type="date"
            value={album?.purchaseDate}
            errors={errors}
          />
          <TextField
            label="Precio (€)"
            name="price"
            inputMode="decimal"
            value={album?.price?.toString().replace('.', ',')}
            errors={errors}
          />
          <TextField
            label="Dirección de la portada"
            name="coverUrl"
            type="url"
            placeholder="https://…"
            value={album?.coverUrl}
            errors={errors}
            wide
          />
          <NotesField label="Notas" name="notes" value={album?.notes} errors={errors} wide />
        </>
      )}
    </EntityDialog>
  )
}
