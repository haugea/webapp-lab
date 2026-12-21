import { display } from './change-query.js'
function quote(value) {
  const text = display(value)
  const prefix = /^(?:[\t\r\n]|[\s\u0000-\u001f]*[=+@\-＝＋＠－])/.test(text) ? "'" : ''
  return '"' + prefix + text.replaceAll('"', '""') + '"'
}
export function toCSV(rows) {
  if (!rows.length) return ''
  const keys = Object.keys(rows[0])
  return [keys.map((k) => (k === 'risk' ? 'Application risk' : k)), ...rows.map((r) => keys.map((k) => r[k]))]
    .map((line) => line.map(quote).join(','))
    .join('\r\n')
}
export function downloadCSV(rows, filename = 'configuration-changes.csv') {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([toCSV(rows)], { type: 'text/csv;charset=utf-8' }))
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
