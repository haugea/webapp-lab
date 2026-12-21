import {getClients,searchClients,quick,field,setScenario} from './client-service.js'
import {downloadCSV} from './change-csv.js'
import {showClient,escapeHTML as esc,copyButton,stamp,status} from './client-detail.js'
import './client.css'

const columns={status:'Status',hostname:'Hostname / Description',ip:'IP address',mac:'MAC address',networkName:'Network',vlan:'VLAN',recentDeviceConnection:'Connection',recentDeviceName:'Connected device',interface:'Port / SSID',lastSeen:'Last seen'}
const filters={networkName:'Network',status:'Status',recentDeviceConnection:'Connection',vlan:'VLAN',ssid:'SSID',manufacturer:'Manufacturer',os:'Operating system',type:'Device type',groupPolicy:'Group policy',recentDeviceName:'Connected device'}
const $=selector=>document.querySelector(selector)
function recent(){
try{return JSON.parse(sessionStorage.getItem('clientQueries')||'[]').filter(v=>typeof v==='string')}catch{return []}
}
function remember(term){
if(term.trim())try{sessionStorage.setItem('clientQueries',JSON.stringify([...new Set([term.trim(),...recent()])].slice(0,6)))}catch{}
}
function searchBox(root,icon,submit,live){
const id=root.id+'Options'
const label=live?'Search clients by name, IP, MAC, user, VLAN or device':'Search clients across all networks'
root.innerHTML=`<div class="field">${icon('search')}<input role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${id}" aria-label="${label}" placeholder="${label}" autocomplete="off" spellcheck="false"><button aria-label="Clear search" hidden>×</button></div><div class="clientOptions" role="listbox" id="${id}" hidden></div>`
const input=root.querySelector('input'),clear=root.querySelector('button'),box=root.querySelector('.clientOptions')
let timer,version=0,selected=-1,actions=[]
function close(){
version++
selected=-1
box.hidden=true
input.setAttribute('aria-expanded','false')
input.removeAttribute('aria-activedescendant')
}
function set(value){
clearTimeout(timer)
close()
input.value=value
clear.hidden=!value
}
function run(value){
set(value)
remember(value)
submit(value)
}
async function suggest(){
close()
const request=version,term=input.value.trim()
try{
const matches=term?await searchClients(term):[]
if(request!==version)return
const items=term?matches.slice(0,6):recent()
if(!term&&!items.length)return
actions=items.map(item=>()=>{if(!term)return run(item)
set(item.hostname)
remember(term)
if(live)live(item.hostname)
showClient(item,icon)})
box.innerHTML='<small>'+(term?matches.length+' matching clients':'Recent searches')+'</small>'+items.map((c,i)=>`<button role="option" tabindex="-1" id="${id+i}">${term?status(c)+' '+esc(c.hostname)+'<small>'+esc(c.ip+' · '+c.networkName)+'</small>':esc(c)}</button>`).join('')
box.querySelectorAll('button').forEach((b,i)=>b.onclick=actions[i])
}catch{if(request!==version)return
actions=[]
box.textContent='Unable to search clients. Try again.'}
input.setAttribute('aria-expanded','true')
box.hidden=false
}
input.onfocus=suggest
input.oninput=()=>{
set(input.value)
timer=setTimeout(()=>{live?.(input.value);if(document.activeElement===input)suggest()},300)
}
input.onkeydown=e=>{
if(e.key==='Escape'){close();return}
if(e.key==='Enter'){e.preventDefault();if(selected>=0)actions[selected]();else run(input.value);return}
if(!['ArrowUp','ArrowDown'].includes(e.key))return
e.preventDefault()
if(box.hidden)return suggest()
if(!actions.length)return
selected=(selected<0&&e.key==='ArrowUp'?actions.length-1:(selected+(e.key==='ArrowUp'?-1:1)+actions.length)%actions.length)
box.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-selected',i===selected))
input.setAttribute('aria-activedescendant',id+selected)
}
clear.onclick=()=>{set('');live?.('');input.focus();close()}
box.onmousedown=e=>e.preventDefault()
input.onblur=close
return set
}

export function mountClients(icon){
const panel=$('#clients'),find=s=>panel.querySelector(s)
panel.innerHTML=`<div class="bar"><h1>Global Client Lookup</h1><span class="demo">Simulated data</span></div>
<p>Search across all networks and inspect current or last known connections.</p>
<div class="metrics"></div>
<section><div class="bar"><h2>${icon('client')} Client inventory</h2><button class="demo" id="exportClients">Export CSV</button></div>
<div id="lookupSearch"></div>
<div class="clientQuick">${Object.keys(quick).map(k=>`<button aria-pressed="false">${k}</button>`).join('')}<button id="resetClients">Clear All Filters</button></div>
<details><summary>Advanced filters</summary><div class="filters"></div></details>
<div id="clientCount" role="status"></div>
<div class="scroll" tabindex="0"><table aria-label="Clients"><thead><tr>${Object.entries(columns).map(([k,v])=>`<th><button data-key="${k}">${v}</button></th>`).join('')}</tr></thead><tbody></tbody></table></div>
<div class="bar pagination"><span></span><select aria-label="Clients per page">${[25,50,100].map(n=>`<option value="${n}">${n} per page</option>`).join('')}</select><button>Previous</button><button>Next</button></div></section>`
const limit=find('.pagination select'),[prev,next]=panel.querySelectorAll('.pagination button'),count=find('#clientCount'),download=find('#exportClients')
let matches=[],page=0,sort,descending,request=0
const search=term=>{refresh();find('input').blur()}
const setLocal=searchBox(find('#lookupSearch'),icon,search,()=>refresh())
searchBox($('#globalClients'),icon,term=>open(term))
function open(term='',key,value){
$('#clientTab').click()
setLocal(term)
for(const s of panel.querySelectorAll('.filters select'))s.value=s.name===key?value:''
for(const b of panel.querySelectorAll('[aria-pressed]'))b.setAttribute('aria-pressed','false')
find('details').open=!!key
refresh()
$('#clientTab').scrollIntoView({block:'nearest'})
}
$('#monitoring').addEventListener('click',e=>{
const b=e.target.closest('[data-client-filter]')
if(b)open('',b.dataset.clientFilter,b.textContent)
})
find('#resetClients').onclick=()=>open()
for(const b of panel.querySelectorAll('[aria-pressed]'))b.onclick=()=>{
b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true')
refresh()}
for(const b of panel.querySelectorAll('th button'))b.onclick=()=>{
descending=sort===b.dataset.key&&!descending
sort=b.dataset.key
refresh()}
function render(){
const size=Number(limit.value),start=page*size
const rows=matches.slice(start,start+size)
for(const th of panel.querySelectorAll('th')){
if(th.firstChild.dataset.key===sort)th.setAttribute('aria-sort',descending?'descending':'ascending')
else th.removeAttribute('aria-sort')}
find('tbody').innerHTML=rows.map(c=>'<tr>'+Object.keys(columns).map(k=>{
const value=esc(field(c,k))
let content=value
if(k==='hostname')content='<button>'+value+'</button><small>'+esc(c.description)+'</small>'
if(k==='status')content=status(c)
if(k==='lastSeen')content=stamp(c.lastSeen)
if(k==='recentDeviceConnection')content=icon(value)+' '+value
if(k==='ip'||k==='mac')content='<button>'+value+'</button>'+copyButton(value,icon)
return '<td>'+content+'</td>'}).join('')+'</tr>').join('')
panel.querySelectorAll('tbody tr').forEach((tr,i)=>tr.onclick=e=>{if(!e.target.closest('[data-copy]'))showClient(rows[i],icon)})
count.textContent=matches.length?matches.length.toLocaleString()+' matching clients':'No matching clients. Try another search or clear filters.'
find('.pagination span').textContent=rows.length? (start+1)+'–'+(start+rows.length)+' of '+matches.length:'0 clients'
prev.disabled=!page
next.disabled=start+size>=matches.length
download.disabled=!matches.length
}
async function refresh(){
const token=++request
const selections=Object.fromEntries([...panel.querySelectorAll('.filters select')].filter(s=>s.value).map(s=>[s.name,s.value]))
find('summary').textContent='Advanced filters'+(Object.keys(selections).length?' ('+Object.keys(selections).length+')':'')
count.textContent='Loading clients…'
download.disabled=true
try{
const rows=await searchClients(find('input').value,{...selections,quickFilters:[...panel.querySelectorAll('[aria-pressed=true]')].map(b=>b.textContent),sort,descending})
if(token!==request)return
matches=rows
page=0
render()
}catch{if(token===request){matches=[];page=0;render();count.textContent='Unable to load clients. Clear filters to retry.'}}
}
prev.onclick=()=>{page--;render()}
next.onclick=()=>{page++;render()}
limit.onchange=()=>{page=0;render()}
download.onclick=()=>downloadCSV(matches.map(c=>Object.fromEntries([...Object.keys(columns),'description','user','manufacturer','os','groupPolicy'].map(k=>[k,k==='lastSeen'?new Date(c.lastSeen).toISOString():field(c,k)]))),'clients.csv')
find('.filters').onchange=refresh
async function load(){
try{
setScenario($('#scenario').value)
const all=await getClients()
const wired=all.filter(c=>!c.ssid).length
const metrics={'Total Clients':all.length,'Online Clients':all.filter(quick.Online).length,'Offline Clients':all.filter(quick.Offline).length,'Wired Clients':wired,'Wireless Clients':all.length-wired,'Newly Seen (24h)':all.filter(quick['New (24h)']).length}
find('.metrics').innerHTML=Object.entries(metrics).map(([label,n])=>`<div>${label}<b>${n.toLocaleString()}</b></div>`).join('')
if(!find('.filters select')){
for(const [key,label] of Object.entries({...filters,hours:'Last seen'})){
const wrapper=document.createElement('label')
wrapper.textContent=label
const s=document.createElement('select')
s.name=key
s.add(new Option('All',''))
if(key==='hours')for(const h of [1,24,168,720])s.add(new Option(h<24?'Last hour':'Last '+h/24+' day(s)',h))
else for(const v of [...new Set(all.map(c=>field(c,key)))].filter(Boolean).sort())s.add(new Option(v,v))
wrapper.append(s)
find('.filters').append(wrapper)
}}
refresh()
}catch{count.textContent='Client inventory unavailable. Refresh to retry.'}
}
$('#scenario').addEventListener('change',load)
load()
}
