import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  CanvasSink,
  Conversion,
  getFirstEncodableAudioCodec,
  getFirstEncodableVideoCodec,
  Input,
  Mp4OutputFormat,
  Output,
  Quality
} from 'mediabunny'

const IMAGE_SIDE = 2048
const VIDEO_SIDE = 1280
const THUMBNAIL_SIDE = 480
const VIDEO_BITRATE = 2_500_000
const MIN_VIDEO_BITRATE = 800_000
const AUDIO_BITRATE = 128_000
/** Supabase admite 50 MB por archivo; se apunta algo por debajo. */
const MAX_BYTES = 50_000_000
const TARGET_BITS = 45_000_000 * 8

/** Error con un mensaje que se puede enseñar tal cual. */
export class MediaProblem extends Error {}

/** Windows no siempre les pone tipo, así que cuenta la extensión. */
const isHeic = (file: File): boolean => /\.hei[cf]$/i.test(file.name)

export interface CompressedMedia {
  file: Blob
  extension: 'webp' | 'mp4'
  thumbnail: Blob
}

export function compressMedia(
  file: File,
  onProgress: (progress: number) => void
): Promise<CompressedMedia> {
  const isImage = file.type.startsWith('image/') || isHeic(file)
  return isImage ? compressImage(file) : compressVideo(file, onProgress)
}

/** Medidas para que el lado mayor no pase de `side`, sin ampliar y en números pares. */
function fit(width: number, height: number, side: number): { width: number; height: number } {
  const scale = Math.min(1, side / Math.max(width, height))
  const even = (value: number) => Math.max(2, Math.round((value * scale) / 2) * 2)
  return { width: even(width), height: even(height) }
}

function toWebp(
  source: CanvasImageSource,
  size: { width: number; height: number },
  quality: number
): Promise<Blob> {
  const canvas = new OffscreenCanvas(size.width, size.height)
  const context = canvas.getContext('2d')!
  context.imageSmoothingQuality = 'high'
  context.drawImage(source, 0, 0, size.width, size.height)
  return canvas.convertToBlob({ type: 'image/webp', quality })
}

async function readImage(file: File): Promise<ImageBitmap> {
  if (!isHeic(file)) return createImageBitmap(file)
  const jpeg = await window.hub.heicToJpeg(await file.arrayBuffer())
  return createImageBitmap(new Blob([jpeg], { type: 'image/jpeg' }))
}

async function compressImage(file: File): Promise<CompressedMedia> {
  if (file.type === 'image/gif') throw new MediaProblem('Los GIF no se pueden subir')
  const bitmap = await readImage(file).catch(() => {
    throw new MediaProblem('Formato de imagen no compatible')
  })
  try {
    const { width, height } = bitmap
    return {
      file: await toWebp(bitmap, fit(width, height, IMAGE_SIDE), 0.8),
      extension: 'webp',
      thumbnail: await toWebp(bitmap, fit(width, height, THUMBNAIL_SIDE), 0.7)
    }
  } finally {
    bitmap.close()
  }
}

async function compressVideo(
  file: File,
  onProgress: (progress: number) => void
): Promise<CompressedMedia> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  try {
    const track = await input.getPrimaryVideoTrack().catch(() => null)
    if (!track || !(await track.canDecode())) {
      throw new MediaProblem('Formato de vídeo no compatible')
    }
    const duration = await input.computeDuration()
    const available = TARGET_BITS / duration - AUDIO_BITRATE
    if (available < MIN_VIDEO_BITRATE) {
      throw new MediaProblem('El vídeo es demasiado largo: el máximo son unos 6 minutos')
    }
    const bitrate = Math.round(Math.min(VIDEO_BITRATE, available, (file.size * 8) / duration))
    const quality = new Quality({ bitrate })
    const width = await track.getDisplayWidth()
    const height = await track.getDisplayHeight()
    const size = fit(width, height, VIDEO_SIDE)
    const videoCodec = await getFirstEncodableVideoCodec(['avc', 'vp9'], { ...size, quality })
    const audioCodec = await getFirstEncodableAudioCodec(['aac', 'opus'])
    if (!videoCodec || !audioCodec) throw new MediaProblem('Este equipo no puede comprimir vídeo')
    const { averagePacketRate } = await track.computePacketStats(100)

    const target = new BufferTarget()
    const conversion = await Conversion.init({
      input,
      output: new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target }),
      tracks: 'primary',
      video: {
        ...size,
        fit: 'contain',
        codec: videoCodec,
        quality,
        forceTranscode: true,
        allowTransformationMetadata: false,
        ...(averagePacketRate > 31 && { frameRate: 30 })
      },
      audio: { codec: audioCodec, quality: new Quality({ bitrate: AUDIO_BITRATE }) },
      // No se copian los metadatos: pueden incluir la ubicación.
      tags: {}
    })
    const lost = conversion.discardedTracks.some((item) => item.track.type !== 'subtitle')
    if (!conversion.isValid || lost) throw new MediaProblem('Formato de vídeo no compatible')
    conversion.onProgress = onProgress
    await conversion.execute()
    if (target.buffer!.byteLength > MAX_BYTES) {
      throw new MediaProblem('El vídeo ocupa demasiado incluso comprimido')
    }

    const start = await track.getFirstTimestamp()
    const frame = await new CanvasSink(track).getCanvas(start + Math.min(1, duration / 2))
    if (!frame) throw new MediaProblem('Formato de vídeo no compatible')
    return {
      file: new Blob([target.buffer!], { type: 'video/mp4' }),
      extension: 'mp4',
      thumbnail: await toWebp(frame.canvas, fit(width, height, THUMBNAIL_SIDE), 0.7)
    }
  } finally {
    input.dispose()
  }
}
