export const fields = {
  adminName: 'Administrator',
  networkName: 'Network',
  type: 'Product type',
  category: 'Category',
  risk: 'Risk level',
  client: 'Change source',
}
export const display = (value) => (typeof value === 'string' ? value : JSON.stringify(value))
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
export function queryChanges(rows, f = {}, now = Date.now()) {
  const term = f.search?.trim().toLowerCase()
  const { sort = 'ts', descending = true } = f
  const value = (row) => (sort === 'risk' ? ['Low', 'Medium', 'High'].indexOf(row.risk) : display(row[sort]))
  return rows
    .filter(
      (row) =>
        Object.keys(fields).every((k) => !f[k] || row[k] === f[k]) &&
        (!f.afterHours || row.afterHours) &&
        (f.range === 'custom'
          ? (!f.from || row.day >= f.from) && (!f.to || row.day <= f.to)
          : !f.range || Date.parse(row.ts) > now - f.range * 3600000) &&
        (!term || Object.values(row).some((v) => display(v).toLowerCase().includes(term))),
    )
    .sort((a, b) => collator.compare(value(a), value(b)) * (descending ? -1 : 1))
}
export function metrics(rows, now) {
  return {
    'Total Changes': rows.length,
    'Changes Last 24 Hours': rows.filter((r) => Date.parse(r.ts) > now - 86400000).length,
    'High-Risk Changes': rows.filter((r) => r.risk === 'High').length,
    'After-Hours Changes': rows.filter((r) => r.afterHours).length,
    'Unique Administrators': new Set(rows.map((r) => r.adminId)).size,
  }
}
