import { mountClients } from "./client-ui.js"
import { mountHistory } from "./change-ui.js"
import { mountFirmware } from "./firmware-ui.js"
import { mountMonitoring } from "./monitoring-ui.js"
import { mountVlsm } from "./vlsm-ui.js"
import './style.css'
import { calculate } from './subnet.js'

const paths = {
  search:"M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6", Wired:"M3 4h18v15h-6v3H9v-3H3zM7 8v3m5-3v3m5-3v3", Wireless:"M2 8q10-9 20 0M5 12q7-6 14 0M9 16q3-3 6 0M12 20h.1",client:"M2 4h20v13H2zM12 17v4m-5 0h10",
  history: "M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2",
  pulse: "M2 12h5l3-9 4 18 3-9h5",
  book: 'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  copy: 'M9 9h12v12H9zM15 6V3H3v12h3',
  layers: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  code: 'M7 7l-5 5 5 5M17 7l5 5-5 5M14 3l-4 18',
}
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`
const $ = selector => document.querySelector(selector)
$('#app').innerHTML = `
<header><nav><strong><img src="/favicon.svg" alt="">SubnetKit</strong>
<div id="globalClients"></div>
<button id="guide">${icon('book')} CIDR guide</button></nav></header>
<main>
<div role="tablist" aria-label="Network tools">
<button role="tab" id="single" aria-controls="subnet" aria-selected="true">${icon("globe")} Subnet calculator</button>
<button role="tab" id="multiple" aria-controls="vlsm" aria-selected="false" tabindex="-1">${icon("layers")} VLSM calculator</button>
<button role="tab" id="monitor" aria-controls="monitoring" aria-selected="false" tabindex="-1">${icon("pulse")} Meraki Monitoring</button>
<button role="tab" id="changes" aria-controls="firmware" aria-selected="false" tabindex="-1">${icon("book")} Meraki Firmware Changelog</button>
<button role="tab" id="historyTab" aria-controls="historyPanel" aria-selected="false" tabindex="-1">${icon("history")} Change History</button>
<button role="tab" id="clientTab" aria-controls="clients" aria-selected="false" tabindex="-1">${icon("search")} Client Lookup</button>
</div>
<div id="subnet" role="tabpanel" aria-labelledby="single">
<h1>IPv4 Subnet Calculator</h1>
<p>Enter an IPv4 address in CIDR notation to calculate its subnet details.</p>
<form>
<label for="cidr">IPv4 address / CIDR</label>
<div class="entry"><div class="field">${icon('globe')}<input id="cidr" value="192.168.1.10/24" spellcheck="false" autocomplete="off" aria-describedby="error"></div>
<button class="primary">Calculate ${icon('arrow')}</button></div>
<div role="alert" id="error"></div>
<div class="examples">Examples: ${['10.0.0.1/8','172.16.0.1/16','192.168.1.1/24'].map(ip => `<button type="button">${ip}</button>`).join('')}</div>
</form>
<div id="output">
<section>
<div class="bar"><h2>${icon('layers')} Subnet details</h2><button id="all">${icon('copy')} Copy all</button></div>
<div id="rows"></div>
<p id="note" hidden></p>
</section>
<section class="binary">
<div class="bar"><h2>${icon('code')} Binary representation</h2><div id="legend"></div></div>
<div id="bits"></div>
</section>
</div>
</div>
<div id="vlsm" role="tabpanel" aria-labelledby="multiple" hidden></div>
<div id="monitoring" role="tabpanel" aria-labelledby="monitor" hidden></div>
<div id="firmware" role="tabpanel" aria-labelledby="changes" hidden></div>
<div id="historyPanel" role="tabpanel" aria-labelledby="historyTab" hidden></div>
<div id="clients" role="tabpanel" aria-labelledby="clientTab" hidden></div>
<div role="status" id="status"></div>
</main>
<dialog aria-labelledby="title"><h2 id="title">CIDR guide</h2>
<p>The number after the slash tells you how many of the 32 address bits identify the network. The remaining bits identify hosts.</p>
<p>For example, /24 leaves 8 host bits, giving 256 addresses. The first is the network address and the last is the broadcast address, leaving 254 usable hosts.</p>
<p>A /31 point-to-point link uses both addresses. A /32 identifies one host. Neither has a broadcast address.</p>
<button class="primary">Close</button></dialog>`

const input = $('#cidr')
let timer
function announce(message) {
  clearTimeout(timer)
  $('#status').textContent = message
  timer = setTimeout(() => $('#status').textContent = '', 2400)
}

async function copy(value) {
  try {
    await navigator.clipboard.writeText(value)
    announce('Copied to clipboard')
  } catch {
    announce('Clipboard unavailable. Select and copy the text manually.')
  }
}

function render() {
  let r
  try {
    r = calculate(input.value)
  } catch (error) {
    $('#error').textContent = error.message
    input.setAttribute('aria-invalid', 'true')
    $('#output').hidden = true
    input.focus()
    return
  }
  $('#error').textContent = ''
  input.removeAttribute('aria-invalid')
  $('#output').hidden = false
  $('#note').hidden = r.prefix < 31
  $('#note').textContent = r.prefix === 31
    ? "Both addresses are usable on a /31 point-to-point link. There is no broadcast address."
    : "A /32 identifies a single host and has no broadcast address."
  const rows = [
    ['Network address', r.network], ['Broadcast address', r.broadcast ?? 'N/A'],
    ['Subnet mask', r.mask], ['Wildcard mask', r.wildcard],
    ['First usable host', r.first], ['Last usable host', r.last],
    ['Total addresses', r.total], ['Usable hosts', r.usable],
  ]
  $('#rows').innerHTML = rows.map(([label, value]) => `
    <div class="row">${label}<b>${value.toLocaleString('en-US')}</b>
    <button aria-label="Copy ${label}">${icon('copy')}</button></div>`).join('')
  document.querySelectorAll('.row button').forEach((button, i) => {
    button.onclick = () => copy(String(rows[i][1]))
  })
  $('#all').onclick = () => copy(rows.map(row => row.join(': ')).join('\n'))
  $('#legend').innerHTML = `<span>Network (${r.prefix})</span><span>Host (${32-r.prefix})</span>`
  $('#bits').innerHTML = r.bits.match(/.{8}/g).map((byte, i) =>
    `<div>${[...byte].map((bit, j) => `<code class="${i*8+j < r.prefix ? 'network' : 'host'}">${bit}</code>`).join('')}</div>`
  ).join('')
}

$('form').onsubmit = event => {
  event.preventDefault()
  render()
}
input.oninput = () => {
  $('#output').hidden = true
  $('#error').textContent = ''
  input.removeAttribute('aria-invalid')
}
document.querySelectorAll('.examples button').forEach(button => {
  button.onclick = () => {
    input.value = button.textContent
    render()
  }
})
$('#guide').onclick = () => $('dialog').showModal()
$('dialog button').onclick = () => $('dialog').close()
render()

mountVlsm($('#vlsm'), icon)
mountMonitoring($("#monitoring"), icon)
mountFirmware($("#firmware"))
const tabs = [...document.querySelectorAll('[role=tab]')]
tabs.forEach((tab, index) => {
  tab.onclick = () => {
    for (const item of tabs) {
      const selected = item === tab
      item.setAttribute('aria-selected', String(selected))
      item.tabIndex = selected ? 0 : -1
      document.getElementById(item.getAttribute('aria-controls')).hidden = !selected
    }
  }
  tab.onkeydown = event => {
    const next = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      Home: 0, End: tabs.length - 1,
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    tabs[next].focus()
    tabs[next].click()
  }
})
mountHistory($("#historyPanel"), $("#recentChanges"), $("#historyTab"), icon)
mountClients(icon)
