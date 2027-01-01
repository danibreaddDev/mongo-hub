import { cardNotices, vehicleNotices, type Notice } from '@shared/notices'
import { documentsRepository } from './repository'

export async function loadDocumentNotices(): Promise<Notice[]> {
  const [identities, healthCards, vehicles] = await Promise.all([
    documentsRepository.identities.list(),
    documentsRepository.healthCards.list(),
    documentsRepository.vehicles.list()
  ])
  return [...vehicleNotices(vehicles), ...cardNotices(identities[0], healthCards[0])]
}
