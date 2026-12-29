import { HealthError, type CellValue, type Grid } from '@shared/health'
import { z } from 'zod'

const API = 'https://sheets.googleapis.com/v4/spreadsheets'

export interface SheetTab {
  id: number
  title: string
  index: number
  hidden: boolean
}

/** Lo que el módulo necesita de una hoja de cálculo. */
export interface Spreadsheet {
  tabs(): Promise<SheetTab[]>
  /** Contenido de cada pestaña, en el mismo orden. Las fechas, como se ven o como número. */
  read(titles: string[], dates?: 'text' | 'number'): Promise<Grid[]>
  /** De esas celdas, las que la hoja enseña como fecha u hora. Posiciones desde cero. */
  dateCells(title: string, cells: string[]): Promise<{ row: number; column: number }[]>
  write(title: string, cells: { cell: string; value: CellValue }[]): Promise<void>
  /** Cambios de estructura: se aplican todos o ninguno. */
  change(requests: object[]): Promise<void>
}

const tabsSchema = z.object({
  sheets: z.array(
    z.object({
      properties: z.object({
        sheetId: z.number(),
        title: z.string(),
        index: z.number(),
        hidden: z.boolean().default(false)
      })
    })
  )
})
const valuesSchema = z.object({
  valueRanges: z.array(
    z.object({
      values: z
        .array(
          z.array(
            z
              .union([z.string(), z.number(), z.boolean(), z.null()])
              .transform((value): CellValue => (typeof value === 'boolean' ? String(value) : value))
          )
        )
        .default([])
    })
  )
})

const formatsSchema = z.object({
  sheets: z
    .array(
      z.object({
        data: z
          .array(
            z.object({
              startRow: z.number().default(0),
              startColumn: z.number().default(0),
              rowData: z
                .array(
                  z.object({
                    values: z
                      .array(
                        z.object({
                          userEnteredFormat: z
                            .object({ numberFormat: z.object({ type: z.string() }).optional() })
                            .optional()
                        })
                      )
                      .default([])
                  })
                )
                .default([])
            })
          )
          .default([])
      })
    )
    .default([])
})

const quote = (title: string): string => `'${title.replaceAll("'", "''")}'`

/** Saca el identificador de un enlace de Google Sheets. */
export const sheetIdFrom = (url: string): string | null =>
  /^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]{20,})/.exec(url.trim())?.[1] ??
  null

function failure(status: number): HealthError {
  if (status === 401) {
    return new HealthError('El permiso de Google ha caducado. Vuelve a conectar.', 'disconnected')
  }
  if (status === 403) {
    return new HealthError(
      'Google no permite usar la hoja. Comprueba que tu cuenta puede editarla y que la API de Google Sheets está activada.'
    )
  }
  if (status === 404) return new HealthError('No se encuentra la hoja con esa cuenta de Google.')
  if (status === 429) return new HealthError('Demasiadas peticiones seguidas. Espera un minuto.')
  return new HealthError(`Google Sheets ha respondido con un error (${status}).`)
}

export function createSpreadsheet(id: string, access: () => Promise<string>): Spreadsheet {
  const call = async (path: string, body?: object): Promise<unknown> => {
    const token = await access()
    const response = await fetch(`${API}/${id}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(30_000)
    })
    if (response.ok) return response.json()
    console.error('Google Sheets', response.status, await response.text().catch(() => ''))
    throw failure(response.status)
  }

  return {
    async tabs() {
      const fields = 'sheets.properties(sheetId,title,index,hidden)'
      const { sheets } = tabsSchema.parse(await call(`?${new URLSearchParams({ fields })}`))
      return sheets.map(({ properties: { sheetId, ...tab } }) => ({ id: sheetId, ...tab }))
    },

    async read(titles, dates = 'text') {
      if (titles.length === 0) return []
      const params = new URLSearchParams({
        valueRenderOption: 'UNFORMATTED_VALUE',
        // Como se ven, en general: la hoja convierte en fecha algunas horas de sueño, como «5-7».
        dateTimeRenderOption: dates === 'text' ? 'FORMATTED_STRING' : 'SERIAL_NUMBER'
      })
      for (const title of titles) params.append('ranges', quote(title))
      const { valueRanges } = valuesSchema.parse(await call(`/values:batchGet?${params}`))
      return valueRanges.map((range) => range.values)
    },

    async dateCells(title, cells) {
      const params = new URLSearchParams({
        fields:
          'sheets.data(startRow,startColumn,rowData.values.userEnteredFormat.numberFormat.type)'
      })
      for (const cell of cells) params.append('ranges', `${quote(title)}!${cell}`)
      const { sheets } = formatsSchema.parse(await call(`?${params}`))
      return sheets
        .flatMap(({ data }) => data)
        .filter(({ rowData }) =>
          ['DATE', 'TIME', 'DATE_TIME'].includes(
            rowData[0]?.values[0]?.userEnteredFormat?.numberFormat?.type ?? ''
          )
        )
        .map(({ startRow, startColumn }) => ({ row: startRow, column: startColumn }))
    },

    async write(title, cells) {
      await call('/values:batchUpdate', {
        // RAW: se guarda tal cual, sin que la hoja lo convierta en fecha o fórmula.
        valueInputOption: 'RAW',
        data: cells.map(({ cell, value }) => ({
          range: `${quote(title)}!${cell}`,
          values: [[value ?? '']]
        }))
      })
    },

    async change(requests) {
      await call(':batchUpdate', { requests })
    }
  }
}
