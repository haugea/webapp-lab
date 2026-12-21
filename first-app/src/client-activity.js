import {hour} from './client-mock.js'
export function history(c){
const e=c.extra, events=[],[current,...prior]=e.locations
function add(time,type,text,location=current,device=location.device){
events.push({time,type,text,network:location.network,device})
}
for(const [i,l] of prior.entries()){
add(l.first,'Client connected','Joined '+l.ssid,l)
add(l.last,'Client disconnected','Left '+l.ssid,l)
const next=e.locations[i]
add(next.first,'Client moved between sites','Previously at '+l.network,next)
}
const start=e.started
if(start-current.first>24*hour){
add(start-22*hour,'Group policy changed','Applied '+c.groupPolicy)
if(c.switchport)add(start-20*hour,'Switch port changed','Moved to port '+c.switchport)
if(c.vlan!==e.expected)add(start-19*hour,'VLAN changed',e.expected+' → '+c.vlan)
if(e.addressing==='DHCP')add(start-18*hour,'IP address changed','Lease updated to '+c.ip)
}
for(let i=e.drops;i>0;i--){
add(start-i*60000-20000,'Client connected','Session established')
add(start-i*60000,'Client disconnected','Link interrupted')
}
const other=e.hardware.find(d=>d.type==='MR'&&d!==e.device)
const initial=e.roams%2?other.name:c.recentDeviceName
for(let i=e.failures;i>0;i--)add(start-i*15000,'Wireless authentication failed',e.authentication+' rejected',current,initial)
if(c.ssid)add(start-1000,'Wireless authentication succeeded',e.authentication+' accepted',current,initial)
add(start,'Client connected',c.ssid||'Port '+c.switchport,current,initial)
for(let i=0;i<e.dhcpFailures;i++)add(start+1000+i*5000,'DHCP failure','Request timed out',current,initial)
if(e.addressing==='DHCP')add(start+2000+e.dhcpFailures*5000,'DHCP address assigned',c.ip,current,initial)
for(let i=e.roams;i>0;i--)add(c.lastSeen-i*60000,'Wireless roam','From '+(i%2?other.name:c.recentDeviceName),current,i%2?c.recentDeviceName:other.name)
if(c.status==='Offline')add(c.lastSeen,'Client disconnected','Session ended')
return events.sort((a,b)=>b.time-a.time)
}
export function path(c){
const e=c.extra,[mx,ms,ap]=e.hardware
const node=(role,d,info)=>({role,name:d.name,status:d.status,info,device:d})
return [{role:'Client',name:c.hostname,status:c.status,info:(c.ssid?c.ssid+' · '+e.band:e.speed+' Mbps')+' · VLAN '+c.vlan},
...(c.ssid?[node('Access point',e.device,'eth0 → port '+(e.device===ap?47:48)+' · 1 Gbps trunk')]:[]),
node('Access / MDF switch',ms,(c.switchport?'Port '+c.switchport+' · ':'')+'Uplink 49 → LAN 1 · 1 Gbps'),
node('MX',mx,'WAN 1 · 1 Gbps'),{role:'Internet',name:'Internet',status:'Unknown',info:'WAN reachability unverified'}]
}
