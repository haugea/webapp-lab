import test from 'node:test'
import assert from 'node:assert/strict'
import {getClients,searchClients,getClientDetails,getClientHistory,getClientConnectionPath,getClientHealth,quick,setScenario} from './client-service.js'
import {toCSV} from './change-csv.js'
const rows=await getClients()
test('stable inventory, device associations and default order',async()=>{
assert.equal(rows.length,2560)
assert.equal(new Set(rows.map(c=>c.mac)).size,rows.length)
assert.equal(new Set(rows.map(c=>c.networkId)).size,40)
for(const [i,c] of rows.entries()){
assert.equal(c.extra.device.site,c.networkName)
assert.equal(c.extra.device.type,c.ssid?'MR':'MS')
assert.ok(c.ssid?!c.switchport:c.switchport<=46)
if(i&&rows[i-1].status===c.status)assert.ok(c.lastSeen<=rows[i-1].lastSeen)
if(i&&quick.Offline(rows[i-1]))assert.ok(quick.Offline(c))
}
setScenario('Healthy')
assert.deepEqual((await getClients()).map(c=>c.mac),rows.map(c=>c.mac))
})
test('all search fields, partial matching, and MAC punctuation',async()=>{
const [c]=await searchClients('mht-lt-0042')
const raw=c.mac.replaceAll(':','')
for(const term of [c.mac,c.mac.replaceAll(':','-'),raw.match(/..../g).join('.'),raw,c.ip,c.user,c.description,c.manufacturer,c.networkName,c.recentDeviceName,String(c.vlan),c.ssid,'Ht-lT']){
assert.ok((await searchClients(term.toUpperCase())).some(r=>r.id===c.id),term)
}
assert.equal((await searchClients('missing-foobar')).length,0)
})
test('filters compose and numeric sort works',async()=>{
const c=rows[0]
const filters={}
for(const key of ['networkName','status','recentDeviceConnection','vlan','ssid','manufacturer','os','groupPolicy','recentDeviceName','type']){
const value=c[key]??c.extra[key]
if(!value)continue
filters[key]=value
assert.deepEqual((await getClients({[key]:value})).map(r=>r.id),rows.filter(r=>(r[key]??r.extra[key])===value).map(r=>r.id))
}
assert.ok((await getClients({...filters,hours:1})).some(r=>r.id===c.id))
for(const [k,fn] of Object.entries(quick))assert.equal((await getClients({quickFilters:[k]})).length,rows.filter(fn).length)
const sorted=await getClients({sort:'vlan',descending:true})
assert.equal(sorted[0].vlan,50)
assert.equal(sorted.at(-1).vlan,10)
})
test('scenario assessments and network scoped history',async()=>{
for(const [host,expected] of Object.entries({'MHT-LT-0042':/Weak wireless.*Frequent roaming/,'MHT-LT-0095':/authentication failures/,'BOS-WS-0108':/CRC.*100 Mbps/,'CON-PRN-0012':/duplicate IP/,'POR-POS-0004':/Unexpected access VLAN/,'BOS-LT-0022':/Informational/,'MHT-WS-0001':/Healthy/})){
const found=await searchClients(host)
assert.equal(found.length,1)
const [c]=found
assert.match(JSON.stringify(await getClientHealth(c.id)),expected)
assert.equal((await getClientConnectionPath(c.id)).length,c.ssid?5:4)
await assert.rejects(getClientDetails(c.id,'N_90'))
const events=await getClientHistory(c.id)
assert.ok(events.every((v,i)=>v.time>=c.firstSeen&&v.time<=c.lastSeen&&(!i||v.time<=events[i-1].time)))
if(quick.Offline(c)){
assert.equal(events[0].type,'Client disconnected')
assert.equal(c.extra.locations.length,3)
}
}
})
test('shared guest addresses and expected printer speeds do not trigger faults',()=>{
assert.equal(rows.filter(c=>c.extra.health.some(h=>h.title.includes('duplicate IP'))).length,2)
assert.ok(rows.filter(c=>c.ip==='192.168.20.35').length>1)
assert.ok(rows.filter(quick.Printers).every(c=>!c.extra.health.some(h=>h.title.includes('100 Mbps'))))
})
test('export quotes multiline values and neutralizes spreadsheet formulas',()=>{
assert.ok(toCSV([{v:'=1,2"\n'}]).includes(`"'=1,2""\n"`))
})
test('monitoring outage is reflected in client state',async()=>{
setScenario('Outage')
const [c]=await searchClients('MHT-WS-0001')
assert.equal(c.status,'Offline')
assert.equal(c.extra.health[0].level,'Critical')
setScenario('Healthy')
})
