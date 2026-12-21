import test from 'node:test'
import assert from 'node:assert/strict'
import { allocate, toCsv } from './vlsm.js'

const parent = '192.168.1.0/24'
const requests = (...counts) => counts.map((hosts, i) => ({ name: 'LAN ' + i, hosts }))

test('sorts largest first, rounds blocks and leaves a contiguous remainder', () => {
  const entries = requests(20, '100', 50)
  const plan = allocate(parent, entries)
  assert.equal(entries[0].hosts, 20)
  assert.deepEqual(plan.allocations.map(r => [r.name, r.network, r.prefix]), [
    ['LAN 1', '192.168.1.0', 25],
    ['LAN 2', '192.168.1.128', 26],
    ['LAN 0', '192.168.1.192', 27],
  ])
  const last = plan.allocations.at(-1)
  assert.equal(last.mask, '255.255.255.224')
  assert.equal(last.first, '192.168.1.193')
  assert.equal(last.last, '192.168.1.222')
  assert.equal(last.broadcast, '192.168.1.223')
  assert.equal(plan.used, 224)
  assert.equal(plan.remaining, 32)
})

test('exact fit across octets and equal requests', () => {
  const plan = allocate('10.0.0.0/23', requests(254, 254))
  assert.equal(plan.remaining, 0)
  assert.equal(plan.allocations[1].network, '10.0.1.0')
  assert.equal(plan.allocations[1].name, 'LAN 1')
})

test('rejects rounded sizes exceeding capacity', () => {
  assert.throws(() => allocate(parent, requests(127, 10)), /Insufficient/)
  assert.throws(() => allocate('10.0.0.0/31', requests(2)), /Insufficient/)
})

test('ordinary LANs reserve endpoints even for small requests', () => {
  const plan = allocate(parent, requests(1, 2))
  assert.deepEqual(plan.allocations.map(r => r.prefix), [30, 30])
})

test('compact mode supports point-to-point links and single hosts', () => {
  const plan = allocate('255.255.255.252/30', requests(1, 2, 1), true)
  assert.deepEqual(plan.allocations.map(r => [r.network, r.prefix, r.broadcast]), [
    ['255.255.255.252', 31, null],
    ['255.255.255.254', 32, null],
    ['255.255.255.255', 32, null],
  ])
  assert.equal(plan.remaining, 0)
})

test('full address space fits without signed overflow', () => {
  const plan = allocate('0.0.0.0/0', requests(4294967294))
  assert.equal(plan.used, 2 ** 32)
  assert.equal(plan.allocations[0].prefix, 0)
})

test('invalid parent, missing names, empty requests and invalid counts', () => {
  assert.throws(() => allocate('192.168.1.1/24', requests(1)), /192\.168\.1\.0\/24/)
  assert.throws(() => allocate('10.0.0.0/33', requests(1)), /prefix/)
  assert.throws(() => allocate(parent, []), /at least one/)
  assert.throws(() => allocate(parent, [{ name: ' ', hosts: 1 }]), /name/)
  for (const n of ['', 0, -1, 1.5, '2e1', '3abc', 4294967295]) {
    assert.throws(() => allocate(parent, requests(n)), /whole host count/)
  }
})

test('CSV escapes names, protects formulas and exports address details', () => {
  const plan = allocate(parent, [{name:'HQ, "West"', hosts:2}, {name:'=1+1', hosts:1}], true)
  const lines = toCsv(plan.allocations).split('\r\n')
  assert.equal(lines.length, 3)
  assert.equal(lines[1], '"HQ, ""West""","2","192.168.1.0","/31","255.255.255.254","N/A","192.168.1.0","192.168.1.1","2"')
  assert.ok(lines[2].startsWith('"\'=1+1"'))
})
