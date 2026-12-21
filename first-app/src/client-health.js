export const thresholds={rssi:-70,snr:20,roams:5,failures:3,drops:4,dhcpFailures:2,crc:30}
export function addressKey(c){return [c.networkId,c.vlan,c.ip].join('/')}
export function assess(c,addresses,t=thresholds){
const e=c.extra, results=[]
function add(level,title,evidence,cause,action){results.push({level,title,evidence,cause,action})}
if(e.device.status==='Offline')add('Critical','Infrastructure offline',c.recentDeviceName+' is offline','Power or uplink loss','Check power and upstream connectivity.')
if(c.status==='Offline'){
add(e.device.status==='Dormant'?'Unknown':'Informational','No live client telemetry','Last seen '+new Date(c.lastSeen).toLocaleString(),'Device asleep or disconnected','Confirm the device is awake before testing.')
return results
}
if(e.rssi<t.rssi)add('Warning','Weak wireless signal',e.rssi+' dBm','Coverage gap','Check AP distance and obstacles.')
if(e.snr<t.snr)add('Warning','Low SNR',e.snr+' dB','RF interference','Inspect channel utilization.')
if(e.roams>=t.roams)add('Warning','Frequent roaming',e.roams+' AP changes in 10 minutes','Overlapping cells','Compare AP coverage and transmit power.')
if(e.failures>=t.failures)add('Warning','Repeated authentication failures',e.failures+' failed '+e.authentication+' attempts before connection','Certificate or trust error','Review RADIUS logs and certificate expiry.')
if(e.drops>=t.drops)add('Warning','Frequent disconnections',e.drops+' drops before this session','Unstable link','Correlate disconnect times with device logs.')
if(e.dhcpFailures>=t.dhcpFailures)add('Warning','DHCP failures',e.dhcpFailures+' timeouts before lease','Exhausted scope','Check available leases and relay.')
const peers=addresses.get(addressKey(c))?.filter(id=>id!==c.id)
if(peers?.length)add('Critical','Potential duplicate IP',c.ip+' also active on VLAN '+c.vlan+' at '+c.networkName+' · '+peers.join(', '),'Overlapping static and DHCP allocations','Compare ARP entries and reservations.')
if(e.expected!==c.vlan)add('Warning','Unexpected access VLAN','Expected '+e.expected+', observed '+c.vlan,'Port profile mismatch','Compare port configuration with intended role.')
if(e.crc>=t.crc)add('Warning','High switch port error rate',e.crc+' CRC errors/min','Damaged cable','Inspect patch leads and port counters.')
if(e.speed===100&&e.expectedSpeed>100)add('Warning','Unexpected 100 Mbps negotiation','Expected '+e.expectedSpeed+' Mbps','Cable pair failure','Test all four pairs and check auto-negotiation.')
if(e.duplex==='Half')add('Critical','Duplex mismatch','Switch half duplex, client full duplex','Forced adapter setting','Compare both link settings.')
if(!results.length)add(e.type==='Unknown'?'Unknown':'Healthy',e.type==='Unknown'?'Unidentified endpoint':'No issues detected','Online · monitored values within limits','No fault indicated','Continue monitoring.')
return results
}
