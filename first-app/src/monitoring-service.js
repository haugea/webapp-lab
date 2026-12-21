const installed = { MX: ["19.4.1", "19.4.2"], MS: ["17.3.4", "17.3.5"], MR: ["31.8.0", "31.8.1"] }

const districts = ['Amber', 'Birch', 'Cobalt', 'Drift', 'Ember', 'Fern', 'Glen', 'Hazel']
const sites = districts.flatMap(district =>
  ['Arcade', 'Landing', 'Point', 'Terrace', 'Vale'].map(place => district + ' ' + place)
)

const scenarios = {
  Healthy: { down: 0, impaired: 0, dormant: 0, latencyMs: 18, lossPercent: 0 },
  Degraded: { down: 2, impaired: 8, dormant: 3, latencyMs: 94, lossPercent: 3.2 },
  Outage: { down: 24, impaired: 10, dormant: 5, latencyMs: 216, lossPercent: 28.5 },
}

// Replace this function with a FastAPI client returning the same snapshot shape.
// WAN measurements cover reachable gateways. Each site has one hub tunnel.
export async function getMonitoring(scenario) {
  if (!Object.hasOwn(scenarios, scenario)) throw new Error('Unknown simulation scenario')
  const { down, impaired, dormant, latencyMs, lossPercent } = scenarios[scenario]
  const devices = sites.flatMap((site, i) => {
    const id = String(i + 1).padStart(2, '0')
    return ['MX', 'MS', 'MR', 'MR'].map((type, slot) => {
      let status = 'Online'
      if (i < down) status = 'Offline'
      else if (slot === 3 && i >= sites.length - dormant) status = 'Dormant'
      else if (i < down + impaired && slot < 2) status = 'Alerting'
      return {
        name: 'SIM-' + id + '-' + type + (slot === 3 ? '02' : '01'),
        firmware: installed[type][(i + slot) % 2],
        site, type, status, ip: `10.40.${i + 1}.${slot + 1}`,
      }
    })
  })
  return {
    scenario, simulated: true, updatedAt: new Date().toISOString(), devices,
    wan: { latencyMs, lossPercent, tunnelsUp: sites.length - down, tunnelsDown: down },
  }
}
