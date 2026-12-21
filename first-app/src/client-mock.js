import {getMonitoring} from './monitoring-service.js'
export const hour=3600000
const profiles=[
['WS','Windows desktop','Dell','Windows 11'],
['LT','Windows laptop','Lenovo','Windows 11',true],
['PRN','Network printer','HP','FutureSmart'],
['POS','POS terminal','NCR','Windows IoT'],
['MB','MacBook','Apple','macOS',true],
['VOIP','VoIP phone','Cisco','PhoneOS'],
['CAM','Security camera','Axis','AXIS OS'],
['IP','iPhone','Apple','iOS',true],
['TAB','iPad','Apple','iPadOS',true],
['AND','Android phone','Samsung','Android',true],
['WT','Smart watch','Apple','watchOS',true],
['IOT','IoT sensor','Bosch','Embedded Linux',true],
['VM','Virtual machine','VMware','Ubuntu Server'],
['SRV','Server','HPE','Windows Server'],
['LT','Windows laptop','Dell','Windows 11',true],
['UNK','Unknown','Unknown','Unknown',true]]
const scenarios={
'1-0':['MHT-WS-0001','healthy'],
'1-1':['MHT-LT-0042','weak'],
'1-14':['MHT-LT-0095','auth'],
'2-0':['BOS-WS-0108','crc'],
'2-1':['BOS-LT-0022','away'],
'3-2':['CON-PRN-0012','duplicate'],
'3-18':[null,'duplicate'],
'4-3':['POR-POS-0004','vlan'],
'5-0':[null,'duplex'],'6-1':[null,'dhcp'],'7-1':[null,'drops']}
const mac=n=>'02:'+n.toString(16).padStart(10,'0').match(/../g).join(':')
const subnet=(site,vlan)=>vlan===20?'192.168.20.':'10.'+(vlan===10?40:vlan)+'.'+site+'.'
const names={10:'Corporate',20:'Guest',30:'Voice',40:'Facilities',50:'Payments'}
export async function simulate(scenario,now){
const {devices}=await getMonitoring(scenario)
const sites=[...new Set(devices.map(d=>d.site))].map((name,i)=>{
const hardware=devices.filter(d=>d.site===name).map((d,j)=>({...d,serial:'SIM-'+d.name,mac:mac(100000+i*10+j),model:{MX:'MX85',MS:i%2?'Catalyst 9300':'MS225-48FP',MR:'MR46'}[d.type]}))
return {name,n:i+1,hardware}
})
return sites.flatMap(({name,n,hardware})=>{
let port=0
return Array.from({length:64},(_,i)=>{
const seed=(n-1)*64+i+1
const [code,type,manufacturer,os,wifi]=profiles[i%16]
const [alias,issue]=scenarios[n+'-'+i]||[]
const mobile=['IP','TAB','WT','AND'].includes(code)
const randomized=mobile&&seed%3!==0
const expected=({POS:50,VOIP:30,CAM:40,IOT:40,UNK:20})[code]||10
const vlan=issue==='vlan'?10:expected
const base=subnet(n,vlan)
const ip=base+(issue==='duplicate'?22:i+20)
const ssid=wifi?names[vlan]:null
const device=hardware[wifi?2+(i+Math.floor(i/16))%2:1]
const switchport=wifi?null:++port
const down=['Dormant','Offline'].includes(device.status)
const offline=down||(issue?issue==='away':seed%5===0)
const lastSeen=now-(offline?(1+seed%180)*hour:seed*17%110*1000)
const firstSeen=lastSeen-(!issue&&seed%13===0?4:720+seed%2000)*hour
const started=lastSeen-(10+seed%120)*60000
const hostname=alias||'SIM'+String(n).padStart(2,'0')+'-'+code+'-'+String(i+1).padStart(4,'0')
const user=mobile||['MB','LT','WS'].includes(code)?['sam','alex','lee','jules'][seed%4]+'.'+['park','chen','roy','diaz','patel'][seed%5]+seed:null
const locations=[{network:name,first: firstSeen,last:lastSeen,ip,device:device.name,vlan,ssid}]
if(code==='LT'&&(issue==='away'||(seed%7===0&&started-firstSeen>500*hour))){
locations[0].first=started-48*hour
for(let j=1;j<=2;j++){
const other=sites[(n-1+j)%sites.length]
locations.push({network:other.name,first:j===2?firstSeen:started-240*hour,last:started-(j===1?72:264)*hour,ip:subnet(other.n,vlan)+(100+i),device:other.hardware[2].name,vlan,ssid})
}}
const expectedSpeed=['PRN','VOIP','CAM','POS'].includes(code)?100:1000
// Meraki-shaped snapshot. All inferred telemetry and identity metadata live under extra.
return {id:'C'+seed,mac:mac(seed*65537),ip,ip6:'2001:db8:'+n+':'+vlan+'::'+(i+20),hostname,description:type+' · '+['Finance','Operations','Sales','Support'][Math.floor(i/16)],manufacturer,os,user,status:offline?'Offline':'Online',networkId:'N_'+n,networkName:name,vlan,namedVlan:names[vlan],ssid,switchport,recentDeviceName:device.name,recentDeviceSerial:device.serial,recentDeviceMac:device.mac,recentDeviceConnection:wifi?'Wireless':'Wired',firstSeen,lastSeen,usage:{sent:seed*137%500000,recv:seed*1103%2000000},groupPolicy:vlan===20?'Guest isolation':mobile?'Mobile':'Normal',
extra:{device,hardware,type,mobile,randomized,locations,started,expected,subnet:base+'0/24',gateway:base+'1',dns:'10.80.0.10, 10.80.0.11',addressing:['PRN','SRV','CAM'].includes(code)?'Static':'DHCP',
...(wifi?{band:'5 GHz',channel:device===hardware[2]?36:149,rssi:issue==='weak'?-81:-45-seed%20,snr:issue==='weak'?13:30+seed%12,authentication:vlan===20?'Captive portal':vlan===40?'WPA2-PSK':'EAP-TLS',roams:issue==='weak'?6:seed%2,failures:issue==='auth'?5:0}:{speed:issue==='crc'?100:expectedSpeed,expectedSpeed,duplex:issue==='duplex'?'Half':'Full',crc:issue==='crc'?82:0,poe:['VOIP','CAM'].includes(code)?'Delivering':'Off',portLabel:type+' drop '+switchport}),
drops:issue==='drops'?5:0,dhcpFailures:issue==='dhcp'?3:0}}
})
})
}
