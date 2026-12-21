import { localTime } from './change-risk.js'
import { getMonitoring } from './monitoring-service.js'

const admins = ['Avery Chen', 'Sam Rivera', 'Robin Patel', 'Dana Brooks', 'Jamie Park', 'Morgan Reed']
const rule = { protocol: 'tcp', srcCidr: '10.40.0.0/16', destCidr: '10.80.0.0/16', destPort: 443 }
const policy = { application: 'Voice', preferredUplink: 'wan1', failover: 'poor performance' }
const templates = {
  MX: [
    ['Firewall', 'Layer 3 outbound rule', { ...rule, policy: 'allow' }, { ...rule, policy: 'deny' }],
    ['Firewall', 'Layer 7 blocked applications', ['P2P'], ['P2P', 'Gaming']],
    ['VLAN', 'Voice VLAN', { id: 30, subnet: '10.30.0.0/24' }, { id: 30, subnet: '10.30.0.0/23' }],
    ['DHCP', 'Guest lease time', '1 day', '4 hours'],
    [
      'Static routes',
      'Warehouse route',
      { subnet: '10.90.0.0/16', gateway: '10.40.1.5' },
      { subnet: '10.90.0.0/16', gateway: '10.40.1.6' },
    ],
    ['AutoVPN', 'Guest subnet participation', 'Enabled', 'Disabled'],
    ['WAN', 'Primary uplink', 'WAN 1', 'WAN 2'],
    ['Traffic shaping', 'Backup bandwidth limit', 'Unlimited', '25 Mbps'],
    ['SD-WAN', 'Voice uplink policy', policy, { ...policy, preferredUplink: 'wan2' }],
    [
      'Port forwarding',
      'HTTPS forwarding',
      null,
      { protocol: 'tcp', publicPort: 443, lanIp: '10.40.1.20', localPort: 443 },
    ],
    ['Device tags', 'Appliance tags', ['branch'], ['branch', 'dual-wan']],
  ],
  MS: [
    ['Access VLAN', 'Access VLAN', 10, 20],
    ['Allowed VLANs', 'Trunk allowed VLANs', '10,20', '10,20,30'],
    ['Native VLAN', 'Native VLAN', 1, 99],
    ['Switch port', 'Port status', 'Enabled', 'Disabled'],
    ['STP priority', 'Bridge priority', 32768, 8192],
    ['STP guard', 'Guard mode', 'Disabled', 'BPDU guard'],
    ['Link aggregation', 'LACP members', [45, 46], [45, 46, 47, 48]],
    ['PoE', 'PoE mode', 'Disabled', 'Enabled'],
    ['Port descriptions', 'Port description', 'Desk', 'Reception phone'],
  ],
  MR: [
    ['SSID status', 'Broadcast service', 'Disabled', 'Enabled'],
    ['Authentication', 'Security mode', 'WPA2 Enterprise', 'WPA3 Enterprise'],
    ['RADIUS', 'Authentication server', { host: '10.10.1.4', port: 1812 }, { host: '10.10.1.7', port: 1812 }],
    ['SSID VLAN', 'Client VLAN', 10, 40],
    ['RF profiles', 'Radio profile', 'Default', 'High density'],
    ['Traffic shaping', 'Per-client limit', '10 Mbps', '20 Mbps'],
    ['Device name', 'AP name', 'Lobby', 'Lobby East'],
  ],
  Organization: [
    ['Administrator permissions', 'Taylor Lin', 'Read-only', 'Full'],
    ['Administrator additions', 'Casey Hill', null, 'Read-only'],
    ['Administrator removals', 'Alex Blake', 'Full', null],
    ['Firmware scheduling', 'Upgrade window', 'Sunday 01:00', 'Sunday 03:00'],
    ['Network creation', 'New network', null, 'Staging'],
    ['Network descriptions', 'Network description', 'Branch', 'Regional sales office'],
  ],
}

const events = Object.entries(templates).flatMap(([type, list]) => list.map((entry) => [type, ...entry]))
const hour = 3600000

// Absolute hourly slots keep existing records stable as the window advances.
export async function mockChanges(now) {
  const { devices } = await getMonitoring('Healthy')
  const rows = []
  const sites = [...new Set(devices.map((d) => d.site))]
  for (let slot = Math.floor(now / hour); slot >= Math.floor(now / hour) - 720; slot--) {
    const seed = Math.imul(slot, 2654435761) >>> 0
    const time = slot * hour + (seed % 3600) * 1000
    if (time > now || time <= now - 720 * hour) continue
    // Thin overnight and weekend activity, retaining scheduled maintenance.
    const busy = !localTime(time).afterHours
    if (!busy && (seed >>> 12) % 4 !== 0) continue
    const [type, category, setting, previous, next] = events[(seed >>> 5) % events.length]
    const site = (seed >>> 9) % sites.length
    const device = devices.find(
      (d) => d.site === sites[site] && d.type === (type === 'Organization' ? 'MX' : type),
    )
    const admin = (seed >>> 17) % admins.length
    const adminName = admins[admin]
    const org = category.startsWith('Administrator')
    const creation = category === 'Network creation'
    const ssid = type === 'MR' && !['RF profiles', 'Device name'].includes(category)
    const ssidNumber = ssid ? (category === 'Traffic shaping' ? 1 : 0) : null
    const ssidName = ssid ? ['Corporate', 'Guest'][ssidNumber] : null
    const port = type === 'MS' && !['STP priority', 'Link aggregation'].includes(category)
    const model = type === 'MS' && site % 2 ? ' (Catalyst 9300)' : ''
    const target =
      type === 'Organization'
        ? ''
        : ssidName || device.name + model + (port ? ' · Port ' + (1 + (seed % 40)) : '')
    const localize = (value) =>
      typeof value === 'object' && value !== null
        ? JSON.parse(JSON.stringify(value).replace('10.40.1.', '10.40.' + (site + 1) + '.'))
        : value
    const networkName = creation ? 'Staging ' + slot : org ? 'Organization-wide' : device.site
    rows.push({
      id: 'CH-' + slot,
      ts: new Date(time).toISOString(),
      adminId: 'A' + (admin + 1),
      adminName,
      adminEmail: adminName.toLowerCase().replace(' ', '.') + '@example.com',
      networkId: org ? null : 'N_' + (creation ? slot : site + 1),
      networkName,
      page:
        { MX: 'Security & SD-WAN', MS: 'Switching', MR: 'Wireless', Organization: 'Organization' }[type] +
        ' / ' +
        category,
      category,
      label: [org ? setting + ' · account ' + slot : setting, target].filter(Boolean).join(' · '),
      oldValue: localize(previous),
      newValue: creation ? networkName : localize(next),
      ssidName,
      ssidNumber,
      type,
      client: seed % 5 === 0 ? 'API' : 'Dashboard',
    })
  }
  return rows
}
