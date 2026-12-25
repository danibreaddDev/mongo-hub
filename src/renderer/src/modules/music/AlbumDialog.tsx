import { albumSchema, FORMAT_LABELS, type Album, type Format } from '@shared/music'
import { EntityDialog } from '../../components/EntityDialog'
import { NotesField, RatingField, SelectField, TextField } from '../../components/Field'
import { CoverField } from './CoverField'
import { useMusic } from './MusicLayout'
import { musicRepository } from './repository'
import { SongsField } from './SongsField'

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
          <RatingField label="Valoración" name="rating" value={album?.rating} errors={errors} />
          <TextField
            label="Fecha de adquisición"
            name="acquiredDate"
            type="date"
            value={album?.acquiredDate}
            errors={errors}
          />
          <SongsField value={album?.songs ?? []} error={errors.songs} />
          <CoverField value={album?.coverUrl} error={errors.coverUrl} />
          <NotesField label="Notas" name="notes" value={album?.notes} errors={errors} wide />
        </>
      )}
    </EntityDialog>
  )
}
