export function dotted(number) {
  return [24, 16, 8, 0].map(shift => (number >>> shift) & 255).join('.')
}

export function calculate(input) {
  const parts = input.trim().split('/')
  if (parts.length !== 2) throw new Error('Enter an IPv4 address and prefix, such as 192.168.1.10/24.')
  const [address, length] = parts
  const octets = address.split('.')
  if (octets.length !== 4 || octets.some(n => !/^(0|[1-9]\d{0,2})$/.test(n) || Number(n) > 255)) {
    throw new Error('Use four decimal numbers from 0 to 255 separated by dots, without leading zeros.')
  }
  if (!/^(0|[1-9]\d?)$/.test(length) || Number(length) > 32) {
    throw new Error('Enter a prefix from /0 to /32 without leading zeros.')
  }

  const prefix = Number(length)
  const ip = octets.reduce((value, n) => value * 256 + Number(n), 0)
  const total = 2 ** (32 - prefix)
  const start = Math.floor(ip / total) * total
  const end = start + total - 1
  // Point-to-point links and single-host routes reserve neither endpoint.
  const reserved = prefix < 31 ? 1 : 0
  return {
    prefix, total, usable: total - 2 * reserved,
    network: dotted(start), broadcast: reserved ? dotted(end) : null,
    first: dotted(start + reserved), last: dotted(end - reserved),
    mask: dotted(2 ** 32 - total), wildcard: dotted(total - 1),
    bits: ip.toString(2).padStart(32, '0'),
  }
}
