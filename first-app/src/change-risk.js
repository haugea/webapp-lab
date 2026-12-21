export const rules = {
  High: {
    Firewall: 'Changes which traffic can cross the firewall.',
    AutoVPN: 'Changes connectivity between sites.',
    WAN: 'May interrupt internet connectivity.',
    'SD-WAN': 'Changes application routing between uplinks.',
    'Static routes': 'May redirect or interrupt routed traffic.',
    'Administrator permissions': 'Changes administrative privileges.',
    'Administrator additions': 'Grants administrative access.',
    'Administrator removals': 'Revokes administrative access.',
    'STP priority': 'May trigger a spanning tree root election.',
    'Allowed VLANs': 'Changes the networks carried by a trunk.',
    Authentication: 'Changes how wireless clients authenticate.',
    RADIUS: 'Changes the trusted authentication server.',
    'Port forwarding': 'Changes inbound access to internal services.',
  },
  Medium: {
    'Access VLAN': 'Moves endpoint traffic between networks.',
    DHCP: 'Changes client address leasing.',
    'Switch port': 'Changes endpoint connectivity.',
    'SSID status': 'Changes wireless availability.',
    'Link aggregation': 'Changes link capacity and redundancy.',
    'Traffic shaping': 'Changes bandwidth allocation.',
    'Firmware scheduling': 'A scheduled reboot may disrupt service.',
    VLAN: 'Changes subnet addressing.',
    'Native VLAN': 'Changes untagged traffic handling.',
    'STP guard': 'Changes loop protection.',
    PoE: 'Changes power delivery to endpoints.',
    'SSID VLAN': 'Changes wireless client segmentation.',
    'RF profiles': 'May affect radio coverage.',
    'Network creation': 'Adds a managed network.',
  },
  Low: Object.fromEntries(
    ['Device name', 'Port descriptions', 'Network descriptions', 'Device tags'].map((key) => [
      key,
      'Only descriptive metadata changed.',
    ]),
  ),
}
export function classifyChange({ category }) {
  for (const [risk, group] of Object.entries(rules)) {
    if (Object.hasOwn(group, category)) return { risk, reason: group[category] }
  }
  return { risk: 'Medium', reason: 'Unrecognized setting. Review the configuration manually.' }
}

export const businessHours = { timeZone: 'America/New_York', days: [1, 2, 3, 4, 5], start: 8, end: 17 }
const clock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: businessHours.timeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
})
export function localTime(ts) {
  const parts = Object.fromEntries(clock.formatToParts(new Date(ts)).map(({ type, value }) => [type, value]))
  const day = [parts.year, parts.month, parts.day].join('-')
  const hour = Number(parts.hour)
  return {
    day,
    afterHours:
      !businessHours.days.includes(new Date(day).getUTCDay()) ||
      hour < businessHours.start ||
      hour >= businessHours.end,
  }
}
