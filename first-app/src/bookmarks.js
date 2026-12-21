const storageKey = 'subnetkit.firmware.v1'

export function loadBookmarks(storage) {
  const values = JSON.parse(storage.getItem(storageKey) ?? '[]')
  if (!Array.isArray(values) || values.some(value => typeof value !== 'string')) {
    throw new Error('Invalid bookmark data')
  }
  return new Set(values)
}

export function toggleBookmark(storage, current, key) {
  const next = new Set(current)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  storage.setItem(storageKey, JSON.stringify([...next]))
  return next
}
