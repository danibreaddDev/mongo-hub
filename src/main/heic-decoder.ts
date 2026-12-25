import libheif from 'libheif-js/wasm-bundle'

/** Valores de la interfaz en C de libheif. */
const COLORSPACE_RGB = 1
const CHROMA_RGBA = 11
const CHANNEL_INTERLEAVED = 10

export interface Bitmap {
  width: number
  height: number
  /** Píxeles en BGRA, como los espera Electron. */
  data: Uint8Array
}

/**
 * Lee una foto HEIC. Con `side` basta una imagen de ese tamaño: se usa la miniatura
 * que casi todas llevan dentro, porque descodificar la foto entera tarda segundos.
 */
export function decodeHeic(file: Uint8Array, side?: number): Bitmap {
  const released: (() => void)[] = []
  const memory = (bytes: number): number => {
    const pointer = libheif._malloc(bytes)
    released.push(() => libheif._free(pointer))
    return pointer
  }
  const read = (pointer: number): number =>
    new DataView(libheif.HEAPU8.buffer).getInt32(pointer, true)

  try {
    const failure = memory(12)
    const out = memory(4)
    const check = () => {
      if (read(failure) !== 0) throw new Error(`HEIC no compatible (${read(failure)})`)
    }

    const context = libheif._heif_context_alloc()
    released.push(() => libheif._heif_context_free(context))
    const source = memory(file.length)
    libheif.HEAPU8.set(file, source)
    libheif._heif_context_read_from_memory_without_copy(failure, context, source, file.length, 0)
    check()
    libheif._heif_context_get_primary_image_handle(failure, context, out)
    check()
    let handle = read(out)
    const photo = handle
    released.push(() => libheif._heif_image_handle_release(photo))

    if (side && libheif._heif_image_handle_get_list_of_thumbnail_IDs(photo, out, 1) > 0) {
      libheif._heif_image_handle_get_thumbnail(failure, photo, read(out), out)
      check()
      handle = read(out)
      const thumbnail = handle
      released.push(() => libheif._heif_image_handle_release(thumbnail))
    }

    libheif._heif_decode_image(failure, handle, out, COLORSPACE_RGB, CHROMA_RGBA, 0)
    check()
    const image = read(out)
    released.push(() => libheif._heif_image_release(image))
    const width = libheif._heif_image_get_width(image, CHANNEL_INTERLEAVED)
    const height = libheif._heif_image_get_height(image, CHANNEL_INTERLEAVED)
    const pixels = libheif._heif_image_get_plane_readonly(image, CHANNEL_INTERLEAVED, out)
    const stride = read(out)

    const step = side ? Math.max(1, Math.floor(Math.max(width, height) / side)) : 1
    const size = { width: Math.floor(width / step), height: Math.floor(height / step) }
    const heap = libheif.HEAPU8
    const data = new Uint8Array(size.width * size.height * 4)
    let target = 0
    for (let y = 0; y < size.height; y++) {
      let from = pixels + y * step * stride
      for (let x = 0; x < size.width; x++, from += step * 4, target += 4) {
        data[target] = heap[from + 2]!
        data[target + 1] = heap[from + 1]!
        data[target + 2] = heap[from]!
        data[target + 3] = 255
      }
    }
    return { ...size, data }
  } finally {
    for (const release of released.reverse()) release()
  }
}
