import { eventNotices, type Notice } from '@shared/notices'
import { musicRepository } from './repository'

export const loadMusicNotices = async (): Promise<Notice[]> =>
  eventNotices(await musicRepository.events.list())
