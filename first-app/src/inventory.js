export const statuses = ['Online', 'Offline', 'Alerting', 'Dormant']

export function summarize(devices) {
  const counts = Object.fromEntries(statuses.map(status => [status, 0]))
  for (const device of devices) counts[device.status]++
  return { Total: devices.length, ...counts }
}

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

export function queryDevices(devices, { search = '', site, type, status, sort = 'name', descending = false } = {}) {
  const term = search.trim().toLowerCase()
  return devices.filter(device =>
    (!site || device.site === site) &&
    (!type || device.type === type) &&
    (!status || device.status === status) &&
    (!term || [device.name, device.ip, device.firmware, device.site, device.type, device.status]
      .some(value => value.toLowerCase().includes(term)))
  ).sort((a, b) => collator.compare(a[sort], b[sort]) * (descending ? -1 : 1))
}
