import { allocate, toCsv } from './vlsm.js'

export function mountVlsm(panel, icon) {
  panel.innerHTML = `
    <h1>VLSM Calculator</h1>
    <p>Divide a parent network into variable-size subnets, largest first.</p>
    <form>
      <label for="parent">Parent network / CIDR</label>
      <div class="field">${icon('globe')}<input id="parent" value="192.168.1.0/24" spellcheck="false"></div>
      <div class="request headings"><span>Subnet name</span><span>Required hosts</span></div>
      <div id="requests"></div>
      <button type="button" id="add">+ Add subnet</button>
      <label class="compact"><input type="checkbox" id="compact"> Use /31 for two-host links and /32 for single hosts</label>
      <div role="alert" id="warning"></div>
      <button class="primary">Allocate subnets ${icon('arrow')}</button>
    </form>
    <section hidden>
      <div class="bar"><h2>${icon('layers')} Allocations</h2><button id="export">${icon('copy')} Export CSV</button></div>
      <div id="summary" role="status"></div>
      <div id="space" aria-hidden="true"></div>
      <div class="scroll" tabindex="0" aria-label="Subnet allocations">
        <table>
          <thead><tr><th>Subnet</th><th>Hosts<br>needed / usable</th><th>Network / CIDR</th><th>Subnet mask</th><th>Broadcast</th><th>Usable range</th></tr></thead>
          <tbody></tbody>
        </table>
      </div>
    </section>`
  const find = selector => panel.querySelector(selector)
  const requests = find('#requests')
  const results = find('section')
  const form = find('form')
  function resetResults() {
    results.hidden = true
    find('#warning').textContent = ''
  }
  form.oninput = resetResults

  function add(name = '', hosts = '') {
    resetResults()
    const row = document.createElement('div')
    row.className = 'request'
    row.innerHTML = `<input aria-label="Subnet name" placeholder="Subnet name">
      <input aria-label="Required hosts" inputmode="numeric" placeholder="Hosts">
      <button type="button" aria-label="Remove subnet">×</button>`
    row.children[0].value = name
    row.children[1].value = hosts
    row.querySelector('button').onclick = () => {
      row.remove()
      resetResults()
      find('#add').focus()
    }
    requests.append(row)
    return row
  }
  find('#add').onclick = () => add().firstElementChild.focus()
  add('Engineering', 100)
  add('Operations', 50)
  add('Guest Wi-Fi', 20)

  function render({ allocations, used, total, remaining }) {
    const format = n => n.toLocaleString('en-US')
    find('#summary').textContent = `${format(used)} of ${format(total)} addresses allocated · ${format(remaining)} remaining`
    const space = find('#space')
    const body = find('tbody')
    space.replaceChildren()
    body.replaceChildren()
    allocations.forEach((r, index) => {
      const color = `hsl(${(253 + 137 * index) % 360} 66% 51%)`
      const segment = document.createElement('div')
      segment.style.background = color
      segment.style.width = 100 * r.total / total + '%'
      segment.title = `${r.name} · ${format(r.total)} addresses`
      space.append(segment)
      const row = body.insertRow()
      row.style.setProperty('--color', color)
      const values = [r.name, `${format(r.hosts)} / ${format(r.usable)}`, `${r.network}/${r.prefix}`,
        r.mask, r.broadcast ?? 'N/A', r.first === r.last ? r.first : r.first + ' –\n' + r.last]
      for (const value of values) row.insertCell().textContent = value
    })
    find('#export').onclick = () => {
      const link = document.createElement('a')
      link.download = 'subnet-allocations.csv'
      link.href = URL.createObjectURL(new Blob([toCsv(allocations)], { type: 'text/csv;charset=utf-8' }))
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    }
    results.hidden = false
  }

  form.onsubmit = event => {
    event.preventDefault()
    resetResults()
    const entries = [...requests.children].map(row => ({
      name: row.children[0].value, hosts: row.children[1].value,
    }))
    try {
      render(allocate(find('#parent').value, entries, find('#compact').checked))
    } catch (error) {
      find('#warning').textContent = error.message
    }
  }
  form.requestSubmit()
}
