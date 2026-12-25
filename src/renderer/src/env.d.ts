import type { Hub } from '../../preload'

declare global {
  interface Window {
    hub: Hub
  }
}
