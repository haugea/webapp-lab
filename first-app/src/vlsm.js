import { calculate, dotted } from './subnet.js'

export function allocate(cidr, requests, compact = false) {
  const parent = calculate(cidr)
  if (cidr.trim().split('/')[0] !== parent.network) {
    throw new Error(`Use the parent network address ${parent.network}/${parent.prefix}.`)
  }
  if (!requests.length) throw new Error('Add at least one subnet.')
  const blocks = requests.map(({ name, hosts }, index) => {
    name = name.trim()
    if (!name) throw new Error(`Enter a name for subnet ${index + 1}.`)
    if (!/^[1-9]\d*$/.test(String(hosts).trim()) || Number(hosts) > 4294967294) {
      throw new Error(`Subnet ${index + 1} needs a whole host count from 1 to 4,294,967,294.`)
    }
    hosts = Number(hosts)
    const size = compact && hosts <= 2 ? hosts : 2 ** Math.ceil(Math.log2(hosts + 2))
    return { name, hosts, size }
  }).sort((a, b) => b.hosts - a.hosts)

  const used = blocks.reduce((sum, block) => sum + block.size, 0)
  if (used > parent.total) {
    throw new Error(`Insufficient address space. Need ${used} addresses but the parent contains ${parent.total}.`)
  }
  // Descending powers of two keep each new block aligned to its prefix.
  let cursor = parseInt(parent.bits, 2)
  const allocations = blocks.map(({ name, hosts, size }) => {
    const subnet = calculate(`${dotted(cursor)}/${32 - Math.log2(size)}`)
    cursor += size
    return { name, hosts, ...subnet }
  })
  return { allocations, used, total: parent.total, remaining: parent.total - used }
}

export function toCsv(allocations) {
  const rows = [['Name','Required hosts','Network','Prefix','Subnet mask','Broadcast','First usable','Last usable','Usable hosts']]
  for (const r of allocations) {
    // Prevent spreadsheet programs from evaluating names as formulas.
    const name = /^[=+@-]/.test(r.name) ? "'" + r.name : r.name
    rows.push([name, r.hosts, r.network, '/' + r.prefix, r.mask, r.broadcast ?? 'N/A', r.first, r.last, r.usable])
  }
  return rows.map(row => row.map(value => '"' + String(value).replaceAll('"', '""') + '"').join(',')).join('\r\n')
}
