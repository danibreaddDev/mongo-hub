import { HealthError, type HealthRepository, type HealthResult } from '@shared/health'

async function unwrap<Value>(result: Promise<HealthResult<Value>>): Promise<Value> {
  const answer = await result
  if (answer.ok) return answer.value
  throw new HealthError(answer.message, answer.code)
}

const { health } = window.hub

/** Único punto de acceso a los datos: la hoja de Google del entrenador. */
export const healthRepository: HealthRepository = {
  status: () => unwrap(health.status()),
  connect: (connection) => unwrap(health.connect(connection)),
  disconnect: () => unwrap(health.disconnect()),
  checkIns: () => unwrap(health.checkIns()),
  training: (tab) => unwrap(health.training(tab)),
  recentTraining: () => unwrap(health.recentTraining()),
  food: () => unwrap(health.food()),
  saveCheckIn: (kind, writes) => unwrap(health.saveCheckIn(kind, writes)),
  saveTraining: (tab, writes) => unwrap(health.saveTraining(tab, writes)),
  addTrainingWeek: () => unwrap(health.addTrainingWeek())
}
