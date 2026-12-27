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

const dateItem = (name: string, date: string, today: string): MaintenanceItem => {
  const left = Math.round((Date.parse(date) - Date.parse(today)) / DAY)
  return {
    name,
    status: statusOf(left, SOON_DAYS),
    remaining:
      left === 0
        ? 'Hoy es el último día'
        : left > 0
          ? `${left === 1 ? 'Falta' : 'Faltan'} ${formatDays(left)}`
          : `Venció hace ${formatDays(-left)}`,
    due: formatDate(date)
  }
}

const oilItem = (dueKm: number, currentKm: number | null): MaintenanceItem => {
  const due = `A los ${formatKm(dueKm)}`
  const name = 'Cambio de aceite'
  if (currentKm === null) {
    return { name, status: 'ok', remaining: 'Añade los kilómetros actuales', due }
  }
  const left = dueKm - currentKm
  return {
    name,
    status: statusOf(left, SOON_KM),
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
