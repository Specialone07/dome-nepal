// Remembers product photos that failed to load (e.g. the file was deleted from Cloudinary) so the
// storefront can skip them: show the next photo, or hide a product that has no working photo at all.
import { useSyncExternalStore } from 'react'

const dead = new Set()
const listeners = new Set()
let version = 0

const subscribe = (cb) => { listeners.add(cb); return () => listeners.delete(cb) }
const snapshot = () => version

export function markBad(url) {
  if (!url || dead.has(url)) return
  dead.add(url)
  version += 1
  listeners.forEach(l => l())
}

/** The product's photos minus any known-dead ones; re-renders when one turns out to be dead. */
export function useWorkingImages(images) {
  useSyncExternalStore(subscribe, snapshot)
  return (images || []).filter(img => img?.url && !dead.has(img.url))
}

export const PLACEHOLDER =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='160' height='200'><rect width='160' height='200' fill='#f5efe0'/><text x='80' y='106' font-size='12' text-anchor='middle' fill='#a8a49e' font-family='sans-serif'>Photo coming soon</text></svg>")

/** onError handler for small images (cart, orders, search): swap in the placeholder once. */
export function onImgError(e) {
  e.currentTarget.onerror = null
  e.currentTarget.src = PLACEHOLDER
}
