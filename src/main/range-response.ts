import { parseRange } from './event-folder'

/** Responde con el tramo que pide el reproductor: sin tramos no se puede avanzar en un vídeo. */
export function rangeResponse(
  request: Request,
  size: number,
  contentType: string,
  read: (range: { start: number; end: number }) => ReadableStream
): Response {
  const header = request.headers.get('range')
  const range = header ? parseRange(header, size) : { start: 0, end: size - 1 }
  if (!range) {
    return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } })
  }
  return new Response(size ? read(range) : null, {
    status: header ? 206 : 200,
    headers: {
      'content-type': contentType,
      'content-length': String(range.end - range.start + 1),
      'accept-ranges': 'bytes',
      ...(header && { 'content-range': `bytes ${range.start}-${range.end}/${size}` })
    }
  })
}
