import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { getReleases, filterReleases, affectedDevices, releaseKey } from './firmware-service.js'
import { getMonitoring } from './monitoring-service.js'
import { loadBookmarks, toggleBookmark } from './bookmarks.js'

test('local simulated sources match the cards and never assert current availability', async () => {
  const releases = await getReleases()
  assert.deepEqual(releases.map(r => r.family), ['MX', 'MS', 'MR', 'Catalyst'])
  for (const { source, ...record } of releases) {
    const url = new URL(source)
    assert.equal(url.protocol, 'file:')
    assert.deepEqual(JSON.parse(await readFile(url, 'utf8')), record)
    assert.equal(record.simulated, true)
    assert.equal(record.availability, 'Unknown')
    assert.ok(Date.parse(record.verifiedAt) >= Date.parse(record.date))
    for (const section of ['fixes', 'features', 'issues', 'security']) assert.ok(record[section].length)
  }
})

test('family filters intersect with version, bug ID and keyword searches', async () => {
  const records = await getReleases()
  for (const r of records) {
    assert.deepEqual(filterReleases(records, r.family, ''), [r])
    for (const term of [releaseKey(r), r.version, r.fixes[0].id, r.issues[0].id]) {
      assert.deepEqual(filterReleases(records, '', ' ' + term.toLowerCase() + ' '), [r])
    }
  }
  assert.deepEqual(filterReleases(records, '', 'autovpn'), [records[0]])
  assert.deepEqual(filterReleases(records, 'MR', 'autovpn'), [])
  assert.deepEqual(filterReleases(records, '', 'certificate'), [records[3]])
})

test('potential impact requires both the family and a listed firmware version', async () => {
  const { devices } = await getMonitoring('Outage')
  const releases = await getReleases()
  const expected = { MX: 20, MS: 20, MR: 40, Catalyst: 0 }
  for (const r of releases) {
    const fixed = affectedDevices(devices, r.family, r.fixes[0])
    const current = affectedDevices(devices, r.family, r.issues[0])
    assert.equal(fixed.length, expected[r.family])
    assert.equal(current.length, expected[r.family])
    assert.ok(current.every(d => d.firmware === r.version && !fixed.includes(d)))
  }
  const bug = releases[0].issues[0]
  assert.deepEqual(affectedDevices([{ type: 'MS', firmware: releases[0].version }, { type: 'MX' }], 'MX', bug), [])
})

test('release and bug bookmarks persist independently and filter the list', async () => {
  const storage = {
    getItem(key) { return this[key] },
    setItem(key, value) { this[key] = value },
  }
  const releases = await getReleases()
  const release = releaseKey(releases[0])
  const bug = releases[1].issues[0].id
  const saved = () => filterReleases(releases, '', '', loadBookmarks(storage))
  const toggle = key => toggleBookmark(storage, loadBookmarks(storage), key)
  assert.deepEqual(saved(), [])
  toggle(release)
  toggle(bug)
  assert.deepEqual(saved(), releases.slice(0, 2))
  toggle(release)
  assert.deepEqual(saved(), [releases[1]])
  toggle(bug)
  assert.deepEqual(saved(), [])
})

test('malformed data and failed storage writes never create false bookmarks', () => {
  const current = new Set()
  assert.throws(() => loadBookmarks({getItem: () => '{}'}))
  assert.throws(() => toggleBookmark({setItem() { throw new Error('quota') }}, current, 'MX'), /quota/)
  assert.equal(current.size, 0)
})
