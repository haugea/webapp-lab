import { getConfigurationChanges } from './change-service.js'
import { fields, display, metrics, queryChanges } from './change-query.js'
import { businessHours } from './change-risk.js'
import { downloadCSV } from './change-csv.js'
import './change.css'

const escape = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const columns = {
  ts: 'Date and Time',
  adminName: 'Administrator',
  networkName: 'Network',
  category: 'Category',
  label: 'Setting Changed',
  oldValue: 'Previous Value',
  newValue: 'New Value',
  risk: 'Risk Level',
}
const dateFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: businessHours.timeZone,
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})
const badge = (r) => `<span class="risk ${r.risk}">${r.risk}</span>`
const timestamp = (r) =>
  dateFormat.format(new Date(r.ts)) + (r.afterHours ? '<small class="late">After hours</small>' : '')
function comparison(value, other, indent = '') {
  const json = JSON.stringify(value, null, 2)
  if (json === JSON.stringify(other, null, 2)) return escape(json)
  if (value === null || typeof value !== 'object' || !other || typeof other !== 'object') {
    return `<mark>${escape(json)}</mark>`
  }
  const array = Array.isArray(value)
  const next = indent + '  '
  const entries = Object.entries(value).map(([key, child]) => {
    const prefix = array ? '' : escape(JSON.stringify(key)) + ': '
    return next + prefix + comparison(child, other[key], next)
  })
  return (array ? '[' : '{') + '\n' + entries.join(',\n') + '\n' + indent + (array ? ']' : '}')
}
function showDetail(dialog, r) {
  const info = {
    'Change ID': r.id,
    'Timestamp (UTC)': r.ts,
    Administrator: r.adminName + ' · ' + r.adminEmail,
    Network: r.networkName,
    'Configuration page': r.page,
    'Setting changed': r.label,
    Source: r.client,
  }
  if (r.ssidName) info.SSID = r.ssidName + ' (#' + r.ssidNumber + ')'
  dialog.innerHTML = `<div class="bar"><h2 id="detailTitle">Change details</h2><button>Close</button></div>
<dl>${Object.entries(info)
    .map(([name, v]) => `<dt>${name}</dt><dd>${escape(v)}</dd>`)
    .join('')}</dl>
${badge(r)} Application risk assessment
<p>${escape(r.reason)}</p>
<div class="comparison">${['Previous', 'New'].map((name, i) => `<div><b>${name} configuration</b><pre>${i ? comparison(r.newValue, r.oldValue) : comparison(r.oldValue, r.newValue)}</pre></div>`).join('')}</div>
<div class="bar"><button class="demo">Copy change JSON</button><span role="status"></span></div>`
  dialog.querySelector('button').onclick = () => dialog.close()
  dialog.querySelector('.demo').onclick = async () => {
    const status = dialog.querySelector('[role=status]')
    try {
      await navigator.clipboard.writeText(JSON.stringify(r, null, 2))
      status.textContent = 'Copied'
    } catch {
      status.textContent = 'Clipboard unavailable'
    }
  }
  dialog.showModal()
}

function chart(rows, key, title) {
  const counts = new Map()
  for (const row of rows) counts.set(row[key], (counts.get(row[key]) || 0) + 1)
  const max = Math.max(...counts.values())
  const entries = [...counts].sort(([a], [b]) => a.localeCompare(b))
  const bars = entries
    .map(([name, count]) => {
      const size = (100 * count) / max + '%'
      if (key === 'day')
        return `<i title="${name} · ${count} changes" aria-label="${name} · ${count} changes" style="height:${size}"></i>`
      return `<div class="distribution"><span>${escape(name)}</span><i style="width:${size}"></i>${count}</div>`
    })
    .join('')
  return `<div><h3>${title}</h3>${key === 'day' ? `<div class="timeline">${bars}</div><div class="bar">${entries[0][0]}<span>${entries.at(-1)[0]}</span></div>` : bars}</div>`
}

export function mountHistory(panel, recent, tab, icon) {
  const dialog = document.createElement('dialog')
  dialog.id = 'changeDetail'
  dialog.setAttribute('aria-labelledby', 'detailTitle')
  document.body.append(dialog)
  const find = (s) => panel.querySelector(s)
  async function load() {
    panel.innerHTML = recent.innerHTML = '<div role="status">Loading configuration changes…</div>'
    const now = Date.now()
    let rows
    try {
      rows = await getConfigurationChanges({}, now)
    } catch {
      for (const target of [panel, recent]) {
        target.innerHTML = '<div role="alert">Unable to load changes.</div><button>Retry</button>'
        target.querySelector('button').onclick = load
      }
      return
    }
    recent.innerHTML = `<div class="bar"><h2>${icon('history')} Recent Configuration Changes</h2><button class="demo">View All Changes</button></div>
<div class="scroll"><table aria-label="Recent changes in Eastern time"><tbody>${rows
      .slice(0, 5)
      .map(
        (r) =>
          `<tr><td>${timestamp(r)}</td><td>${escape(r.adminName)}</td><td>${escape(r.networkName)}</td><td><button>${escape(r.label)}</button></td><td>${badge(r)}</td></tr>`,
      )
      .join('')}</tbody></table></div>${rows.length ? '' : 'No recent changes'}`
    recent.querySelectorAll('tr').forEach((tr, i) => (tr.onclick = () => showDetail(dialog, rows[i])))
    panel.innerHTML = `<div class="bar"><h1>Change History</h1><span class="demo">Simulated data</span></div>
<p>Times in New York · Risk levels are assessed by this app, not supplied by Meraki.</p>
<div class="metrics"></div>
<section><details><summary>Change analytics</summary><div class="charts"></div></details></section>
<section>
<div class="bar"><h2>${icon('history')} Configuration changes</h2><button id="clearHistory">Clear All Filters</button><button class="demo">Export CSV</button></div>
<div class="filters">
<input name="search" type="search" aria-label="Global keyword search" placeholder="Search changes">
${Object.entries(fields)
  .map(
    ([key, name]) =>
      `<select name="${key}" aria-label="${name}"><option value="">${name}</option>${[
        ...new Set(rows.map((r) => r[key])),
      ]
        .sort()
        .map((v) => `<option>${escape(v)}</option>`)
        .join('')}</select>`,
  )
  .join('')}
<select name="range" aria-label="Date range"><option value="1">Last hour</option><option value="24">Last 24 hours</option><option value="168">Last 7 days</option><option selected value="720">Last 30 days</option><option value="custom">Custom date range</option></select>
<label><input type="checkbox" name="afterHours"> After-hours changes only</label>
<label hidden>From <input name="from" type="date"></label><label hidden>To <input name="to" type="date"></label>
</div>
<div class="scroll" tabindex="0" aria-label="Configuration changes"><table><thead><tr>${Object.entries(
      columns,
    )
      .map(([key, name]) => `<th><button data-sort="${key}">${name}</button></th>`)
      .join('')}<th>Details</th></tr></thead><tbody></tbody></table></div>
<div class="bar pagination"><span role="status"></span><select aria-label="Rows per page">${[25, 50, 100].map((n) => `<option value="${n}">${n} per page</option>`).join('')}</select><button>Previous</button><button>Next</button></div></section>`
    const controls = [...panel.querySelectorAll('[name]')]
    const [prev, next] = panel.querySelectorAll('.pagination button')
    const limit = find('.pagination select')
    const download = find('button.demo')
    let sort = 'ts',
      descending = true,
      page = 0,
      matches = []
    function render(newPage = 0) {
      page = newPage
      const filters = Object.fromEntries(
        controls.map((c) => [c.name, c.type === 'checkbox' ? c.checked : c.value]),
      )
      for (const c of controls) if (c.type === 'date') c.parentElement.hidden = filters.range !== 'custom'
      matches = queryChanges(rows, { ...filters, sort, descending }, now)
      find('.metrics').innerHTML = Object.entries(metrics(matches, now))
        .map(([label, n]) => `<div>${label}<b>${n}</b></div>`)
        .join('')
      find('.charts').innerHTML = matches.length
        ? [
            ['day', 'Changes over time'],
            ['adminName', 'By administrator'],
            ['type', 'By product type'],
            ['risk', 'By risk level'],
          ]
            .map(([k, t]) => chart(matches, k, t))
            .join('')
        : 'No matching changes'
      for (const b of panel.querySelectorAll('[data-sort]')) {
        if (b.dataset.sort === sort)
          b.parentElement.setAttribute('aria-sort', descending ? 'descending' : 'ascending')
        else b.parentElement.removeAttribute('aria-sort')
      }
      const start = page * limit.value
      const visible = matches.slice(start, start + Number(limit.value))
      find('tbody').innerHTML =
        visible
          .map(
            (r) =>
              `<tr><td>${timestamp(r)}</td><td>${escape(r.adminName)}</td><td>${escape(r.networkName)}</td><td>${escape(r.category)}<small>${r.type} · ${r.client}</small></td><td>${escape(r.label)}</td>${[r.oldValue, r.newValue].map((v) => `<td><div class="clipped">${escape(display(v))}</div></td>`).join('')}<td>${badge(r)}</td><td><button aria-label="View ${escape(r.id)}">View</button></td></tr>`,
          )
          .join('') || '<tr><td colspan="9">No matching changes. Try clearing filters.</td></tr>'
      panel.querySelectorAll('tbody tr').forEach((tr, i) => {
        if (visible[i]) tr.onclick = () => showDetail(dialog, visible[i])
      })
      find('.pagination span').textContent =
        (matches.length ? `${start + 1}–${start + visible.length} of ` : '') + matches.length + ' changes'
      prev.disabled = !page
      next.disabled = start + visible.length >= matches.length
      download.disabled = !matches.length
    }
    prev.onclick = () => render(page - 1)
    next.onclick = () => render(page + 1)
    download.onclick = () => downloadCSV(matches)
    limit.onchange = find('.filters').oninput = () => render()
    for (const b of panel.querySelectorAll('[data-sort]'))
      b.onclick = () => {
        descending = sort === b.dataset.sort && !descending
        sort = b.dataset.sort
        render()
      }
    find('#clearHistory').onclick = () => {
      for (const c of controls)
        if (c.type === 'checkbox') c.checked = false
        else c.value = c.name === 'range' ? '720' : ''
      render()
    }
    recent.querySelector('button').onclick = () => {
      sort = 'ts'
      descending = true
      find('#clearHistory').click()
      tab.click()
      tab.focus()
      tab.scrollIntoView({ block: 'start' })
    }
    render()
  }
  load()
}
