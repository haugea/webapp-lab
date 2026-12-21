import test from 'node:test'
import assert from 'node:assert/strict'
import { calculate } from './subnet.js'

test('non-octet boundary in the upper half of IPv4', () => {
  assert.deepEqual(calculate(' 192.168.23.255/20 '), {
    prefix: 20, total: 4096, usable: 4094, network: '192.168.16.0',
    broadcast: '192.168.31.255', first: '192.168.16.1', last: '192.168.31.254',
    mask: '255.255.240.0', wildcard: '0.0.15.255', bits: '11000000101010000001011111111111',
  })
})

test('all prefix sizes including /0', () => {
  for (let p = 0; p <= 32; p++) {
    const result = calculate('0.0.0.0/' + p)
    assert.equal(result.total, 2 ** (32 - p))
    assert.equal(result.usable, result.total - (p < 31 ? 2 : 0))
    assert.equal(result.network, '0.0.0.0')
    const binary = ip => ip.split('.').map(n => Number(n).toString(2).padStart(8, '0')).join('')
    assert.equal(binary(result.mask), '1'.repeat(p).padEnd(32, '0'))
    assert.equal(binary(result.wildcard), '0'.repeat(p).padEnd(32, '1'))
  }
})

for (const [prefix, first, last, broadcast] of [
  [0, '0.0.0.1', '255.255.255.254', '255.255.255.255'],
  [30, '255.255.255.253', '255.255.255.254', '255.255.255.255'],
  [31, '255.255.255.254', '255.255.255.255', null],
  [32, '255.255.255.255', '255.255.255.255', null],
]) {
  test('host boundaries /' + prefix, () => {
    const r = calculate('255.255.255.255/' + prefix)
    assert.deepEqual([r.first, r.last, r.broadcast], [first, last, broadcast])
  })
}

test('invalid addresses and prefixes', () => {
  for (const value of ['', '::1/32', '1.2.3/24', '01.2.3.4/24', '1..3.4/24', '256.2.3.4/0',
    ...['', '/', '/-1', '/33', '/01', '/2.5', '/24/1', '/ 4'].map(s => '1.2.3.4' + s)]) {
    assert.throws(() => calculate(value), Error, value)
  }
})
