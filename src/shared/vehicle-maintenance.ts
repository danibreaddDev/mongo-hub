import type { Vehicle } from './documents'
import { localDate } from './event-dates'
import { formatDate } from './fields'

type VehicleDates = Pick<
  Vehicle,
  'currentKm' | 'oilChangeKm' | 'oilIntervalKm' | 'inspectionDate' | 'insuranceExpiry'
>

export interface MaintenanceItem {
  name: string
  status: 'ok' | 'soon' | 'overdue'
  /** Kilómetros o días que faltan; negativo si se ha pasado y null si no se sabe. */
  left: number | null
  /** Lo que falta o lo que se ha pasado. */
  remaining: string
  /** Cuándo toca: kilómetros o fecha. */
  due: string
}

/** Con cuánta antelación se avisa. */
const SOON_KM = 1000
const SOON_DAYS = 30

const DAY = 24 * 60 * 60 * 1000

export const formatKm = (km: number): string => `${km.toLocaleString('es')} km`

/** Kilómetros a los que toca el próximo cambio de aceite, si se sabe. */
export const nextOilChange = (
  vehicle: Pick<Vehicle, 'oilChangeKm' | 'oilIntervalKm'>
): number | null =>
  vehicle.oilChangeKm === null || vehicle.oilIntervalKm === null
    ? null
    : vehicle.oilChangeKm + vehicle.oilIntervalKm

const statusOf = (left: number, soon: number): MaintenanceItem['status'] =>
  left < 0 ? 'overdue' : left <= soon ? 'soon' : 'ok'

/** Días exactos cuando queda poco; meses cuando queda mucho. */
const formatDays = (days: number): string => {
  if (days > 60) return `${Math.round(days / 30.44)} meses`
  return days === 1 ? '1 día' : `${days} días`
}

export const dateItem = (
  name: string,
  date: string,
  today: string,
  soonDays = SOON_DAYS
): MaintenanceItem => {
  const left = Math.round((Date.parse(date) - Date.parse(today)) / DAY)
  return {
    name,
    status: statusOf(left, soonDays),
    left,
    remaining:
      left === 0
        ? 'Hoy es el último día'
        : left > 0
          ? `${left === 1 ? 'Falta' : 'Faltan'} ${formatDays(left)}`
          : `Venció hace ${formatDays(-left)}`,
    due: formatDate(date)
  }
}

export const OIL_CHANGE = 'Cambio de aceite'

const oilItem = (dueKm: number, currentKm: number | null): MaintenanceItem => {
  const due = `A los ${formatKm(dueKm)}`
  const name = OIL_CHANGE
  if (currentKm === null) {
    return { name, status: 'ok', left: null, remaining: 'Añade los kilómetros actuales', due }
  }
  const left = dueKm - currentKm
  return {
    name,
    status: statusOf(left, SOON_KM),
    left,
    remaining:
      left === 0
        ? 'Toca ahora'
        : left > 0
          ? `Faltan ${formatKm(left)}`
          : `Te has pasado ${formatKm(-left)}`,
    due
  }
}

/** Lo próximo que toca en un vehículo. Solo sale aquello de lo que hay datos. */
export function maintenanceOf(vehicle: VehicleDates, today = localDate()): MaintenanceItem[] {
  const oilKm = nextOilChange(vehicle)
  return [
    oilKm !== null && oilItem(oilKm, vehicle.currentKm),
    vehicle.inspectionDate && dateItem('ITV', vehicle.inspectionDate, today),
    vehicle.insuranceExpiry && dateItem('Seguro', vehicle.insuranceExpiry, today)
  ].filter((item) => !!item)
}
