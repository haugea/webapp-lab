import test from 'node:test'
import assert from 'node:assert/strict'
import { getMonitoring } from './monitoring-service.js'
import { queryDevices, summarize } from './inventory.js'

test('simulated inventory has 40 networks and 160 unique devices', async () => {
  const { simulated, updatedAt, devices } = await getMonitoring('Healthy')
  assert.equal(simulated, true)
  assert.ok(Number.isFinite(Date.parse(updatedAt)))
  assert.equal(devices.length, 160)
  for (const field of ['name', 'ip']) {
    assert.equal(new Set(devices.map(d => d[field])).size, 160)
  }
  const sites = new Set(devices.map(d => d.site))
  assert.equal(sites.size, 40)
  for (const site of sites) {
    assert.deepEqual(queryDevices(devices, { site }).map(d => d.type).sort(), ['MR','MR','MS','MX'])
  }
})

for (const [scenario, Online, Offline, Alerting, Dormant] of [
  ['Healthy', 160, 0, 0, 0],
  ['Degraded', 133, 8, 16, 3],
  ['Outage', 39, 96, 20, 5],
]) {
  test(scenario + ' counts and gateway availability', async () => {
    const { devices, wan } = await getMonitoring(scenario)
    assert.deepEqual(summarize(devices), { Total: 160, Online, Offline, Alerting, Dormant })
    assert.equal(wan.tunnelsDown, queryDevices(devices, { type: 'MX', status: 'Offline' }).length)
    assert.equal(wan.tunnelsUp + wan.tunnelsDown, 40)
  })
}

test('scenario severity increases latency and loss while preserving identities', async () => {
  const snapshots = await Promise.all(['Healthy', 'Degraded', 'Outage'].map(getMonitoring))
  for (const field of ['latencyMs', 'lossPercent']) {
    const [low, mid, high] = snapshots.map(s => s.wan[field])
    assert.ok(low < mid && mid < high)
  }
  const identities = snapshot => snapshot.devices.map(({ name, site, ip }) => [name, site, ip])
  for (const snapshot of snapshots.slice(1)) assert.deepEqual(identities(snapshot), identities(snapshots[0]))
  await assert.rejects(getMonitoring('invalid'), /Unknown/)
})

test('search and site, type and status filters intersect', async () => {
  const { devices } = await getMonitoring('Degraded')
  const filters = { search: '  sim-01 ', site: 'Amber Arcade', type: 'MR', status: 'Offline' }
  assert.equal(queryDevices(devices, filters).length, 2)
  for (const change of [{ search: 'absent' }, { site: 'Amber Point' }, { status: 'Online' }]) {
    assert.equal(queryDevices(devices, { ...filters, ...change }).length, 0)
  }
  assert.equal(queryDevices(devices, {search: '10.40.12.1'}).length, 1)
})

test('numeric address sorting works both ways without mutating the snapshot', async () => {
  const { devices } = await getMonitoring('Healthy')
  const before = structuredClone(devices)
  const sorted = queryDevices(devices, {sort:'ip'})
  assert.equal(sorted[4].ip, '10.40.2.1')
  assert.deepEqual(queryDevices(devices, {sort:'ip', descending:true}), sorted.reverse())
  assert.deepEqual(devices, before)
})
