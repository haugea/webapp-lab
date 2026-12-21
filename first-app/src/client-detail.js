import {getClientDetails,getClientHistory,getClientHealth,getClientConnectionPath} from './client-service.js'
export const escapeHTML=v=>String(v??'—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const esc=escapeHTML
export const copyButton=(value,icon)=>`<button class="clientCopy" data-copy="${value}" aria-label="Copy ${value}">${icon('copy')}</button>`
const exact=t=>new Date(t).toLocaleString()
function duration(ms){
const minutes=Math.floor(ms/60000)
if(minutes<1)return 'under 1 min'
if(minutes<60)return minutes+' min'
if(minutes<1440)return Math.floor(minutes/60)+'h '+minutes%60+'m'
return Math.floor(minutes/1440)+'d'
}
export const stamp=t=>`<time title="${exact(t)}">${duration(Date.now()-t)} ago</time>`
export const status=c=>`<span class="clientStatus" data-state="${esc(c.status)}">${esc(c.status)}</span>`
document.addEventListener('click',async event=>{
const button=event.target.closest('.clientCopy')
if(!button)return
const old=button.innerHTML
try{await navigator.clipboard.writeText(button.dataset.copy);button.textContent='Copied'}catch{button.textContent='Copy failed'}
setTimeout(()=>button.innerHTML=old,1400)
})
function info(title,pairs,icon){
return '<h3>'+title+'</h3><dl>'+Object.entries(pairs).map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}${v&&['Hostname','MAC address','IP address','IPv6','Serial','Username','Default gateway'].includes(k)?copyButton(esc(v),icon):''}</dd>`).join('')+'</dl>'
}
function showDevice(name){
const panel=document.querySelector('#monitoring')
document.querySelector('#monitor').click()
panel.querySelector('#clear').click()
const input=panel.querySelector('input')
input.value=name
input.dispatchEvent(new Event('input',{bubbles:true}))
input.scrollIntoView({block:'center'})
}
function changes(name){
document.querySelector('#historyTab').click()
document.querySelector('#clearHistory')?.click()
const select=document.querySelector('#historyPanel [name=networkName]')
if(select){
select.value=name
select.dispatchEvent(new Event('input',{bubbles:true}))
select.scrollIntoView({block:'center'})
}}
export async function showClient(row,icon){
const dialog=document.createElement('dialog')
dialog.id='clientDetail'
dialog.setAttribute('aria-label','Client details')
document.body.append(dialog)
dialog.onclose=()=>dialog.remove()
dialog.innerHTML='<div class="bar"><h2>'+esc(row.hostname)+'</h2><button>Close ×</button></div><div role="status">Loading client…</div>'
dialog.querySelector('button').onclick=()=>dialog.close()
dialog.showModal()
const body=dialog.lastChild
try{
const [c,health,nodes,events]=await Promise.all([getClientDetails,getClientHealth,getClientConnectionPath,getClientHistory].map(fn=>fn(row.id,row.networkId)))
const e=c.extra,online=c.status==='Online',session=duration(c.lastSeen-e.started)
const connection=c.ssid?{'Access point':c.recentDeviceName,Model:e.device.model,Serial:c.recentDeviceSerial,SSID:c.ssid,Band:e.band,Channel:e.channel,RSSI:e.rssi+' dBm',SNR:e.snr+' dB',Authentication:e.authentication,Duration:session}:
{Switch:c.recentDeviceName,Model:e.device.model,Serial:c.recentDeviceSerial,'Switch port':c.switchport,'Port description':e.portLabel,'Port status':online?'Up':'Up at last contact','Negotiated speed':e.speed+' Mbps',Duplex:e.duplex,'Access VLAN':c.vlan===30?10:c.vlan,'Voice VLAN':30,PoE:e.poe,'Port errors':e.crc+' CRC/min',Warnings:health.filter(h=>/port|duplex|negotiation|VLAN/i.test(h.title)).map(h=>h.title).join(', ')||'None recorded'}
const mb=k=>(k/1024).toFixed(1)+' MB'
body.removeAttribute('role')
body.innerHTML=`<div class="bar">${status(c)}<span>${esc(c.networkName)}</span><button id="clientChanges">Network change history ${icon('arrow')}</button></div>
<h3>Client Health</h3><small>Application-generated assessments · simulated observations</small>
${health.map(h=>`<div class="finding" data-state="${esc(h.level)}"><b>${esc(h.level)} · ${esc(h.title)}</b><div>${esc(h.evidence)}</div><small>Possible cause · ${esc(h.cause)}</small><div>${esc(h.action)}</div></div>`).join('')}
<h3>Simulated logical connection path</h3>
<small>${online?'Current association':'Last known association'} · Inferred topology with current infrastructure status. Actual traffic route unverified.</small>
<div class="clientPath">${nodes.map((node,i)=>`<div data-state="${esc(node.status)}">${icon(node.device?node.device.type==='MR'?'Wireless':'layers':i?'globe':'client')}<div>${node.device?'<button data-device="'+esc(node.name)+'">'+esc(node.name)+'</button>':esc(node.name)} · ${esc(node.status)}<small>${esc(node.role)} · ${esc(node.info)}</small></div></div>`).join('')}</div>
${info('Client information',{Hostname:c.hostname,Description:c.description,Username:c.user,Manufacturer:c.manufacturer,'Device type':e.type,'Operating system':c.os,'MAC address':c.mac,Status:c.status},icon)}
${info((online?'Current':'Last known')+' network information',{Network:c.networkName,'IP address':c.ip,IPv6:c.ip6,Subnet:e.subnet,'Default gateway':e.gateway,'VLAN ID':c.vlan,'VLAN name':c.namedVlan,'DNS servers':e.dns,Addressing:e.addressing,'Group policy':c.groupPolicy},icon)}
${info((online?'Current':'Last known')+' '+c.recentDeviceConnection.toLowerCase()+' connection',connection,icon)}
${info('Activity',{'First seen':exact(c.firstSeen),'Last seen':exact(c.lastSeen),[online?'Current session':'Last session']:session,Uploaded:mb(c.usage.sent),Downloaded:mb(c.usage.recv),'Total usage':mb(c.usage.sent+c.usage.recv)},icon)}
<h3>Historical networks</h3><small>${e.randomized?'Private MAC detected. ':''}Locations use simulated client ID. Other randomized addresses may appear separately.</small>
${e.locations.map((l,i)=>`<div class="location"><b>${i?'Previous':online?'Current':'Most recent'} · ${esc(l.network)}</b><div>${exact(l.first)} – ${exact(l.last)}</div>${esc(l.ip+' · '+l.device+' · VLAN '+l.vlan+(l.ssid?' · '+l.ssid:''))}</div>`).join('')}
<div class="bar"><h3>Connection history</h3><select aria-label="History period"><option value="1">Last hour</option><option value="24">Last 24 hours</option><option value="168">Last 7 days</option><option selected value="720">Last 30 days</option></select></div><div class="clientEvents"></div>`
body.querySelector('#clientChanges').onclick=()=>{dialog.close();changes(c.networkName)}
for(const b of body.querySelectorAll('[data-device]'))b.onclick=()=>{dialog.close();showDevice(b.dataset.device)}
const period=body.querySelector('select')
period.onchange=()=>body.querySelector('.clientEvents').innerHTML=events.filter(v=>Date.now()-v.time<=period.value*3600000).map(v=>`<div><small>${exact(v.time)} · ${esc(v.network)} · ${esc(v.device)}</small><b>${esc(v.type)}</b> · ${esc(v.text)}</div>`).join('')||'No events in this period.'
period.onchange()
}catch{body.textContent='Unable to load client details. Close and try again.'}
}
