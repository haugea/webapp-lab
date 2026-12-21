import mx from './releases/MX.json' with { type: 'json' }
import ms from './releases/MS.json' with { type: 'json' }
import mr from './releases/MR.json' with { type: 'json' }
import catalyst from './releases/Catalyst.json' with { type: 'json' }

// A future FastAPI client can return the same records with hosted source URLs.
// Announcement status and verification dates provide no evidence of availability.
export async function getReleases() {
  return [mx, ms, mr, catalyst].map(record => ({
    ...structuredClone(record),
    source: new URL(`./releases/${record.family}.json?no-inline`, import.meta.url).href,
    availability: 'Unknown',
  }))
}

export function releaseKey(release) {
  return release.family + ' ' + release.version
}

export function affectedDevices(devices, family, bug) {
  return devices.filter(d => d.type === family && bug.affectedVersions.includes(d.firmware))
}

export function filterReleases(records, family, query, bookmarks = null) {
  const term = query.trim().toLowerCase()
  return records.filter(r => {
    if (family && r.family !== family) return false
    const bugs = [...r.fixes, ...r.issues]
    if (bookmarks && !bookmarks.has(releaseKey(r)) && !bugs.some(b => bookmarks.has(b.id))) return false
    const fields = [releaseKey(r), r.announcementStatus, ...r.features, ...r.security,
      ...bugs.flatMap(b => [b.id, b.text, ...b.affectedVersions])]
    return fields.some(value => value.toLowerCase().includes(term))
  })
}
