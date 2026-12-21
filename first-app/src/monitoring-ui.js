import { getMonitoring } from './monitoring-service.js'
import { queryDevices, statuses, summarize } from './inventory.js'

const columns = { name: 'Device', site: 'Site', type: 'Type', firmware: 'Firmware', ip: 'LAN IP', status: 'Status' }
const limit = 10

export function mountMonitoring(panel, icon) {
  const find = selector => panel.querySelector(selector)
  panel.innerHTML = `
    <div class="bar"><h1>Meraki Monitoring</h1><span class="demo">Simulated data</span></div>
    <p>All devices, networks and measurements are fictional.</p>
    <div class="bar controls">
      <label>Scenario <select id="scenario"><option>Healthy</option><option>Degraded</option><option>Outage</option></select></label>
      <span id="updated" role="status"></span>
      <button id="refresh">Refresh</button>
    </div>
    <div role="alert"></div>
    <div id="snapshot" hidden>
      <section>
        <div class="metrics" id="counts"></div>
        <div class="metrics" id="wan">
          <div>WAN latency<b id="latency"></b></div>
          <div>Packet loss<b id="loss"></b></div>
          <div>AutoVPN tunnels<b id="tunnels"></b></div>
        </div>
        <small>Latency and loss cover reachable gateways. Each site has one simulated tunnel.</small>
      </section>
      <section>
        <div class="bar"><h2>${icon('pulse')} Device inventory</h2><button id="clear">Clear filters</button></div>
        <div class="filters">
          <input type="search" placeholder="Search devices, IPs or sites" aria-label="Search devices">
          <select id="site" aria-label="Site"><option value="">All sites</option></select>
          <select id="type" aria-label="Device type"><option value="">All types</option></select>
          <select id="statusFilter" aria-label="Device status"><option value="">All statuses</option></select>
        </div>
        <div class="scroll" tabindex="0" aria-label="Simulated device inventory">
          <table aria-label="Simulated devices"><thead><tr></tr></thead><tbody></tbody></table>
        </div>
        <div class="bar pagination">
          <span role="status" id="matches"></span>
          <button id="prev">Previous</button><button id="next">Next</button>
        </div>
      </section>
      <section id="recentChanges"></section>
    </div>`

  let devices = []
  let sort = 'name'
  let descending = false
  let page = 0
  const headers = {}
  for (const [key, label] of Object.entries(columns)) {
    const header = document.createElement('th')
    const button = document.createElement('button')
    button.textContent = label
    button.onclick = () => {
      descending = key === sort && !descending
      sort = key
      render()
    }
    header.append(button)
    headers[key] = header
    find('thead tr').append(header)
  }

  function render(newPage = 0) {
    const matches = queryDevices(devices, {
      search: find('input').value, site: find('#site').value,
      type: find('#type').value, status: find('#statusFilter').value, sort, descending,
    })
    page = Math.max(0, Math.min(newPage, Math.ceil(matches.length / limit) - 1))
    const start = page * limit
    for (const header of Object.values(headers)) header.removeAttribute('aria-sort')
    headers[sort].setAttribute('aria-sort', descending ? 'descending' : 'ascending')
    const body = find('tbody')
    body.replaceChildren()
    for (const device of matches.slice(start, start + limit)) {
      const row = body.insertRow()
      for (const key of Object.keys(columns)) {
        const cell = row.insertCell()
        cell.textContent = device[key]
        if (key === "site" || (key === "name" && device.type !== "MX")) {
          const link = document.createElement("button")
          link.textContent = device[key]
          link.title = "View clients at " + device[key]
          link.dataset.clientFilter = key === "site" ? "networkName" : "recentDeviceName"
          cell.replaceChildren(link)
        }
        if (key === 'status') cell.dataset.state = device.status
      }
    }
    find('#matches').textContent = matches.length
      ? `${start + 1}–${start + body.rows.length} of ${matches.length} devices`
      : 'No matching devices'
    find('#prev').disabled = page === 0
    find('#next').disabled = start + limit >= matches.length
  }

  find('#prev').onclick = () => render(page - 1)
  find('#next').onclick = () => render(page + 1)
  find('.filters').oninput = () => render()
  find('#clear').onclick = () => {
    for (const control of find('.filters').children) control.value = ''
    render()
  }

  function options(selector, values) {
    const select = find(selector)
    const previous = select.value
    select.replaceChildren(select.options[0], ...values.map(value => new Option(value, value)))
    select.value = values.includes(previous) ? previous : ''
  }
  options('#statusFilter', statuses)

  async function refresh() {
    const scenario = find('#scenario')
    scenario.disabled = find('#refresh').disabled = true
    find('[role=alert]').textContent = ''
    find('#updated').textContent = 'Updating…'
    try {
      const snapshot = await getMonitoring(scenario.value)
      devices = snapshot.devices
      const sites = [...new Set(devices.map(device => device.site))].sort()
      options('#site', sites)
      options('#type', [...new Set(devices.map(device => device.type))].sort())
      const counts = find('#counts')
      counts.replaceChildren()
      for (const [state, count] of Object.entries(summarize(devices))) {
        const metric = document.createElement('div')
        const value = document.createElement('b')
        value.dataset.state = state
        value.textContent = count
        metric.append(state, value)
        counts.append(metric)
      }
      const { latencyMs, lossPercent, tunnelsUp, tunnelsDown } = snapshot.wan
      find('#latency').textContent = latencyMs + ' ms'
      find('#loss').textContent = lossPercent + '%'
      find('#tunnels').textContent = `${tunnelsUp} up · ${tunnelsDown} down`
      find('#updated').textContent = `${sites.length} networks · Last updated ${new Date(snapshot.updatedAt).toLocaleString()}`
      render()
      find('#snapshot').hidden = false
    } catch {
      find('#snapshot').hidden = true
      find('#updated').textContent = ''
      find('[role=alert]').textContent = 'Unable to load monitoring data. Try Refresh.'
    } finally {
      scenario.disabled = find('#refresh').disabled = false
    }
  }
  find('#scenario').onchange = refresh
  find('#refresh').onclick = refresh
  refresh()
}
