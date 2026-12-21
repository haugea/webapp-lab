import {simulate,hour} from './client-mock.js'
import {addressKey,assess} from './client-health.js'
import {history,path} from './client-activity.js'

export const quick={
Online:c=>c.status==='Online', Offline:c=>c.status==='Offline',
'New (24h)':c=>Date.now()-c.firstSeen<=24*hour,Unknown:c=>c.extra.type==='Unknown',
Mobile:c=>c.extra.mobile,Printers:c=>c.extra.type==='Network printer',
'Potential issues':c=>c.extra.health.some(h=>['Critical','Warning'].includes(h.level))}
const normalize=s=>s.replace(/[:.\-]/g,'').toLowerCase()
const collator=new Intl.Collator('en',{numeric:true,sensitivity:'base'})
export function field(c,key){
if(key==='interface')return c.ssid||'Port '+c.switchport
return c[key]??c.extra[key]??''
}
let snapshot
const epoch=Date.now()
export function setScenario(name){
snapshot=simulate(name,epoch).then(rows=>{
const addresses=new Map()
for(const c of rows.filter(quick.Online)){
const key=addressKey(c)
if(!addresses.has(key))addresses.set(key,[])
addresses.get(key).push(c.id)
}
return rows.map(c=>{
c.extra.health=assess(c,addresses)
const index=[c.id,c.hostname,c.description,c.ip,c.ip6,c.user,c.manufacturer,c.networkName,c.recentDeviceName,c.vlan,c.ssid,c.os,c.extra.type,...c.extra.health.map(h=>h.title)].join('\n').toLowerCase()
return {c,index,mac:normalize(c.mac)}
})
})
}
async function data(){
if(!snapshot)setScenario('Healthy')
return snapshot
}
export async function getClients(filters={}){return searchClients('',filters)}
export async function searchClients(query,{sort,descending,quickFilters=[],hours,...filters}={}){
const term=query.trim().toLowerCase(),hex=normalize(term)
const macQuery=/^[a-f0-9]+$/.test(hex)
const pairs=Object.entries(filters).filter(([,v])=>v!==''&&v!=null)
const since=hours?Date.now()-hours*hour:0
const rows=(await data()).filter(({c,index,mac})=>
(!term||index.includes(term)||(macQuery&&mac.includes(hex)))&&c.lastSeen>=since&&
quickFilters.every(k=>quick[k](c))&&pairs.every(([k,v])=>String(field(c,k))===String(v))).map(r=>r.c)
return rows.sort((a,b)=>sort?collator.compare(field(a,sort),field(b,sort))*(descending?-1:1):Number(quick.Online(b))-Number(quick.Online(a))||b.lastSeen-a.lastSeen)
}
export async function getClientDetails(id,networkId){
const row=(await data()).find(({c})=>c.id===id&&(!networkId||networkId===c.networkId))
if(!row)throw Error('Client unavailable')
return row.c
}
export async function getClientHistory(...args){return history(await getClientDetails(...args))}
export async function getClientHealth(...args){return (await getClientDetails(...args)).extra.health}
export async function getClientConnectionPath(...args){return path(await getClientDetails(...args))}
