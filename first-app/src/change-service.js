import { mockChanges } from './change-mock.js'
import { classifyChange, localTime } from './change-risk.js'
import { queryChanges } from './change-query.js'

export async function getConfigurationChanges(filters = {}, now = Date.now()) {
  // Replace this local source with normalized records from GET /api/changes.
  const rows = await mockChanges(now)
  return queryChanges(
    rows.map((row) => ({ ...row, ...classifyChange(row), ...localTime(row.ts) })),
    filters,
    now,
  )
}
