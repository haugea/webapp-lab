import test from 'node:test'
import assert from 'node:assert/strict'
import { getConfigurationChanges } from './change-service.js'
import { fields, queryChanges, metrics } from './change-query.js'
import { localTime, classifyChange, rules } from './change-risk.js'
import { toCSV } from './change-csv.js'

const now = Date.parse('2026-12-21T18:50:00Z')
const rows = await getConfigurationChanges({}, now)
test('stable rolling inventory history with multiple sources and all risk categories', async () => {
  assert.ok(rows.length >= 250)
  assert.deepEqual(await getConfigurationChanges({}, now), rows)
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length)
  assert.deepEqual(new Set(rows.map((r) => r.client)), new Set(['API', 'Dashboard']))
  assert.deepEqual(new Set(rows.map((r) => r.category)), new Set(Object.values(rules).flatMap(Object.keys)))
  for (const [i, r] of rows.entries()) {
    assert.ok(Date.parse(r.ts) <= now && now - Date.parse(r.ts) < 720 * 3600000)
    if (i) assert.ok(rows[i - 1].ts > r.ts)
    assert.match(r.adminEmail, /@example\.com$/)
  }
})
test('risk mapping and reasons', () => {
  for (const [level, categories] of Object.entries({
    High: [
      'Firewall',
      'AutoVPN',
      'WAN',
      'Static routes',
      'Administrator permissions',
      'STP priority',
      'Allowed VLANs',
      'Authentication',
      'Port forwarding',
    ],
    Medium: [
      'Access VLAN',
      'DHCP',
      'Switch port',
      'SSID status',
      'Link aggregation',
      'Traffic shaping',
      'Firmware scheduling',
    ],
    Low: ['Device name', 'Port descriptions', 'Network descriptions', 'Device tags'],
  })) {
    for (const category of categories) {
      const result = classifyChange({ category })
      assert.equal(result.risk, level)
      assert.ok(result.reason)
    }
  }
})
test('Eastern business hours before and after both DST changes', () => {
  for (const [day, start] of [
    ['2026-03-06', 13],
    ['2026-03-09', 12],
    ['2026-10-30', 12],
    ['2026-11-02', 13],
  ]) {
    const open = Date.parse(day + 'T' + start + ':00Z')
    assert.equal(localTime(open - 1).afterHours, true)
    assert.equal(localTime(open).afterHours, false)
    assert.equal(localTime(open + 9 * 3600000 - 1).afterHours, false)
    assert.equal(localTime(open + 9 * 3600000).afterHours, true)
  }
  assert.ok(localTime('2026-03-08T16:00Z').afterHours)
  assert.equal(localTime('2026-03-09T03:59Z').day, '2026-03-08')
})
test('filters independently and together, custom dates and sort', () => {
  const target = rows.find((r) => r.afterHours && r.category === 'Firewall')
  const combined = {
    afterHours: true,
    range: 'custom',
    from: target.day,
    to: target.day,
    search: target.id.toLowerCase(),
  }
  for (const key of [...Object.keys(fields), 'afterHours']) {
    combined[key] = target[key]
    assert.deepEqual(
      queryChanges(rows, { [key]: target[key] }),
      rows.filter((r) => r[key] === target[key]),
    )
  }
  assert.deepEqual(queryChanges(rows, combined), [target])
  for (const range of [1, 24, 168, 720])
    assert.deepEqual(
      queryChanges(rows, { range }, now),
      rows.filter((r) => now - Date.parse(r.ts) < range * 3600000),
    )
  assert.deepEqual(
    queryChanges(rows, { range: 'custom', from: target.day, to: target.day }),
    rows.filter((r) => r.day === target.day),
  )
  assert.deepEqual(queryChanges(rows, { descending: false }), [...rows].reverse())
  assert.equal(queryChanges(rows, { search: 'missing-setting' }).length, 0)
})
test('filtered summaries and complete safe CSV', () => {
  const subset = queryChanges(rows, { risk: 'High' })
  assert.deepEqual(Object.values(metrics(subset, now)), [
    subset.length,
    subset.filter((r) => now - Date.parse(r.ts) < 86400000).length,
    subset.length,
    subset.filter((r) => r.afterHours).length,
    new Set(subset.map((r) => r.adminId)).size,
  ])
  const csv = toCSV(subset)
  assert.equal(csv.split('\r\n').length, subset.length + 1)
  for (const r of subset) assert.ok(csv.includes('"' + r.id + '"'))
  assert.ok(csv.includes('""srcCidr""'))
  assert.equal(toCSV([{ a: ' =SUM(1,2)', b: 'line\n"two"' }]), `"a","b"\r\n"' =SUM(1,2)","line\n""two"""`)
})
