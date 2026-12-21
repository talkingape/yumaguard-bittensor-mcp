const mask=(1n<<64n)-1n
const rotate=(word:bigint,bits:bigint)=>((word<<bits)|(word>>(64n-bits)))&mask
function little(word:bigint) {
  const bytes=Buffer.alloc(8)
  bytes.writeBigUInt64LE(word&mask)
  return bytes
}
export function xxhash64(bytes:Buffer,seed=0n) {
  const first=11400714785074694791n,second=14029467366897019727n,third=1609587929392839161n,fourth=9650029242287828579n,fifth=2870177450012600261n
  const round=(acc:bigint,word:bigint)=>rotate((acc+word*second)&mask,31n)*first&mask
  let offset=0,hash=seed+fifth
  if(bytes.length>=32) {
    const lanes=[seed+first+second,seed+second,seed,seed-first]
    while(offset+32<=bytes.length) for(let index=0;index<4;index++,offset+=8) lanes[index]=round(lanes[index],bytes.readBigUInt64LE(offset))
    hash=lanes.reduce((acc,lane,index)=>acc+rotate(lane,[1n,7n,12n,18n][index]),0n)&mask
    for(const lane of lanes) hash=((hash^round(0n,lane))*first+fourth)&mask
  }
  hash=(hash+BigInt(bytes.length))&mask
  for(;offset+8<=bytes.length;offset+=8) hash=(rotate(hash^round(0n,bytes.readBigUInt64LE(offset)),27n)*first+fourth)&mask
  if(offset+4<=bytes.length) {
    hash=(rotate(hash^(BigInt(bytes.readUInt32LE(offset))*first&mask),23n)*second+third)&mask
    offset+=4
  }
  for(;offset<bytes.length;offset++) hash=rotate(hash^(BigInt(bytes[offset])*fifth&mask),11n)*first&mask
  hash=(hash^(hash>>33n))*second&mask
  hash=(hash^(hash>>29n))*third&mask
  return little(hash^(hash>>32n))
}
export function twox128(name:string) {
  const bytes=Buffer.from(name)
  return Buffer.concat([xxhash64(bytes),xxhash64(bytes,1n)]).toString('hex')
}
export function blakeNetuid(netuid:number) {
  const iv=[0x6a09e667f3bcc908n,0xbb67ae8584caa73bn,0x3c6ef372fe94f82bn,0xa54ff53a5f1d36f1n,0x510e527fade682d1n,0x9b05688c2b3e6c1fn,0x1f83d9abfb41bd6bn,0x5be0cd19137e2179n]
  const state=[...iv,...iv]
  state[0]^=0x01010010n
  state[12]^=2n
  state[14]^=mask
  const schedules=['0123456789abcdef','ea489fd61c02b753','b8c052fdae367194','7931dcbe265a40f8','905724afe1bc683d','2c6a0b834d75fe19','c51fed4a0763928b','db7ec13950f4862a','6fe9b308c2d714a5','a2847615fb9e3cd0']
  for(let round=0;round<12;round++) {
    const schedule=schedules[round%10]
    for(let lane=0;lane<8;lane++) {
      const top=lane%4,step=lane>>2,mid=4+(top+step)%4,low=8+(top+2*step)%4,end=12+(top+3*step)%4
      for(let half=0;half<2;half++) {
        const word=schedule[2*lane+half]==='0'?BigInt(netuid):0n
        state[top]=(state[top]+state[mid]+word)&mask
        state[end]=rotate(state[end]^state[top],half?48n:32n)
        state[low]=(state[low]+state[end])&mask
        state[mid]=rotate(state[mid]^state[low],half?1n:40n)
      }
    }
  }
  return [0,1].map(index=>little(iv[index]^(index?0n:0x01010010n)^state[index]^state[index+8]).toString('hex')).join('')
}
export function u16(value:number) {
  const bytes=Buffer.alloc(2)
  if(!Number.isInteger(value)) throw Error('Invalid u16')
  bytes.writeUInt16LE(value)
  return bytes.toString('hex')
}
export const prefix=(name:string)=>'0x'+twox128('SubtensorModule')+twox128(name)
export const key=(name:string,netuid:number)=>prefix(name)+(name==='LiquidAlphaOn'?blakeNetuid(netuid):name==='MechanismCountCurrent'?xxhash64(Buffer.from(u16(netuid),'hex')).toString('hex'):'')+u16(netuid)
export const endpoints={finney:'https://entrypoint-finney.opentensor.ai:443',testnet:'https://test.finney.opentensor.ai:443'}
export type Network=keyof typeof endpoints
export function compact(bytes:Buffer,offset=0) {
  const first=bytes.readUInt8(offset)
  switch(first&3) {
    case 0:return [first>>2,1]
    case 1:return [bytes.readUInt16LE(offset)>>>2,2]
    case 2:return [bytes.readUInt32LE(offset)>>>2,4]
    default:throw Error('Oversized SCALE length')
  }
}
export function vector(bytes:Buffer,width:1|2|4) {
  const [length,start]=compact(bytes)
  if(start+length*width!==bytes.length) throw Error('Invalid SCALE vector length')
  const values=Array.from({length},(_,index)=>bytes.readUIntLE(start+index*width,width))
  if(width===1&&values.some(value=>value>1)) throw Error('Invalid SCALE boolean')
  return values
}
const fields=['SubnetworkN','Tempo','Kappa','CommitRevealWeightsEnabled','LiquidAlphaOn','AlphaValues','MechanismCountCurrent','Incentive','Dividends','Consensus','ValidatorTrust','ValidatorPermit','Active','StakeWeight'] as const
const tables=['Weights','Bonds'] as const
type Field=typeof fields[number]
type Pair=[number,number]
type Rows=Record<number,Pair[]>
export function metadataDefaults(bytes:Buffer) {
  if(bytes.subarray(0,5).toString('hex')!=='6d6574610e') throw Error('Expected metadata v14')
  const start=bytes.indexOf(Buffer.from('<SubtensorModule\x01<SubtensorModule'))
  if(start<0) throw Error('SubtensorModule unavailable')
  const defaults=new Map<string,Buffer>()
  for(const name of [...fields,...tables,'Keys','SubnetOwnerHotkey','BlockAtRegistration','LastUpdate']) {
    const hashers=name==='LiquidAlphaOn'?[2]:name==='MechanismCountCurrent'?[5]:['Weights','Bonds','Keys','BlockAtRegistration'].includes(name)?[6,6]:[6]
    const descriptor=Buffer.concat([Buffer.of(name.length*4),Buffer.from(name),Buffer.of(1,1,hashers.length*4,...hashers)])
    const index=bytes.indexOf(descriptor,start)
    if(index<0) throw Error(`Unexpected map or hasher for ${name}`)
    let offset=index+descriptor.length
    offset+=compact(bytes,offset)[1]
    offset+=compact(bytes,offset)[1]
    const [length,size]=compact(bytes,offset)
    defaults.set(name,bytes.subarray(offset+size,offset+size+length))
  }
  return defaults
}
export async function capture(network:Network,netuid:number,block?:string) {
  const rpc=client(network)
  const hash:string=block??await rpc('chain_getFinalizedHead')
  const [header,runtime,metadata,size]=await Promise.all([rpc('chain_getHeader',[hash]),rpc('state_getRuntimeVersion',[hash]),rpc('state_getMetadata',[hash]),rpc('state_getStorage',[key('SubnetworkN',netuid),hash])])
  if(runtime.specVersion!==600) throw Error('Recheck storage layout for new runtime')
  if(!size) throw Error('Unknown subnet')
  const defaults=metadataDefaults(Buffer.from(metadata.slice(2),'hex'))
  async function read(keys:string[]) {
    const output=new Map<string,string|null>()
    for(let offset=0;offset<keys.length;offset+=100) {
      const [set]=await rpc('state_queryStorageAt',[keys.slice(offset,offset+100),hash])
      if(set.block!==hash) throw Error('Block mismatch')
      for(const [name,value] of set.changes) output.set(name,value)
    }
    if(keys.some(name=>!output.has(name))) throw Error('Missing RPC result')
    return output
  }
  const values=await read([...fields,'SubnetOwnerHotkey','LastUpdate'].map(name=>key(name,netuid)))
  const defaulted:Field[]=[]
  function bytes(name:Field) {
    const value=values.get(key(name,netuid))
    if(value!==null && value!==undefined) return Buffer.from(value.slice(2),'hex')
    defaulted.push(name)
    return defaults.get(name)!
  }
  const count=bytes('SubnetworkN').readUInt16LE()
  if(!count||count>4096) throw Error('Unsupported subnet size')
  async function sparse(name:typeof tables[number]) {
    const base=key(name,netuid),keys:string[]=[]
    while(true) {
      const page:string[]=await rpc('state_getKeysPaged',[base,128,keys.at(-1)??null,hash])
      if(page.length&&keys.length&&page[0]<=keys.at(-1)!) throw Error('Non-advancing cursor')
      keys.push(...page)
      if(page.length<128) break
    }
    const rows:Rows={}
    for(const [storage,value] of await read(keys)) {
      if(!value||!storage.startsWith(base)||storage.length!==base.length+4) throw Error('Unexpected sparse key')
      const uid=Buffer.from(storage.slice(-4),'hex').readUInt16LE()
      rows[uid]=vector(Buffer.from(value.slice(2),'hex'),4).map(word=>[word&65535,word>>>16])
    }
    return rows
  }
  const [Weights,Bonds]=await Promise.all(tables.map(sparse))
  const owner=values.get(key('SubnetOwnerHotkey',netuid))
  const self=Object.keys(Weights).map(Number).filter(uid=>uid<count&&Weights[uid].some(([target])=>target===uid))
  const targets=[...new Set(Object.values(Weights).flatMap(row=>row.map(([target])=>target).filter(target=>target<count)))]
  const uidKey=(name:string,uid:number)=>key(name,netuid)+u16(uid)
  const extra=await read([...self.map(uid=>uidKey('Keys',uid)),...targets.map(uid=>uidKey('BlockAtRegistration',uid))])
  const ownerSelfUid=self.find(uid=>owner&&extra.get(uidKey('Keys',uid))===owner)??null
  const registration:Record<number,number>={}
  for(const uid of targets) {
    const value=extra.get(uidKey('BlockAtRegistration',uid))
    registration[uid]=value?Number(Buffer.from(value.slice(2),'hex').readBigUInt64LE()):0
  }
  const updates=Buffer.from(values.get(key('LastUpdate',netuid))!.slice(2),'hex')
  const [length,offset]=compact(updates)
  if(length!==count||updates.length!==offset+8*count) throw Error('LastUpdate length mismatch')
  const LastUpdate=Array.from({length},(_,index)=>Number(updates.readBigUInt64LE(offset+8*index)))
  const alpha=bytes('AlphaValues')
  const result={network,netuid,hash,height:Number(header.number),utc:new Date().toISOString(),specVersion:Number(runtime.specVersion),defaulted,
    ownerSelfUid,registration,LastUpdate,SubnetworkN:count,Tempo:bytes('Tempo').readUInt16LE(),Kappa:bytes('Kappa').readUInt16LE(),CommitRevealWeightsEnabled:bytes('CommitRevealWeightsEnabled').readUInt8()===1,
    LiquidAlphaOn:bytes('LiquidAlphaOn').readUInt8()===1,AlphaValues:[alpha.readUInt16LE(),alpha.readUInt16LE(2)],MechanismCountCurrent:bytes('MechanismCountCurrent').readUInt8(),
    Incentive:vector(bytes('Incentive'),2),Dividends:vector(bytes('Dividends'),2),Consensus:vector(bytes('Consensus'),2),ValidatorTrust:vector(bytes('ValidatorTrust'),2),
    ValidatorPermit:vector(bytes('ValidatorPermit'),1),Active:vector(bytes('Active'),1),StakeWeight:vector(bytes('StakeWeight'),2),Weights,Bonds}
  for(const name of fields.slice(7)) if((result[name] as number[]).length!==count) throw Error(`${name} length mismatch`)
  return result
}
export type Snapshot=Awaited<ReturnType<typeof capture>>
export function client(network:Network) {
  if(!Object.hasOwn(endpoints,network)) throw Error('Unknown network')
  return async (method:'chain_getFinalizedHead'|'chain_getHeader'|'state_getRuntimeVersion'|'state_getKeysPaged'|'state_queryStorageAt'|'state_getStorage'|'state_getMetadata',params:unknown[]=[])=>{
    const response=await fetch(endpoints[network],{method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',method,params,id:1})})
    if(!response.ok) throw Error(`${method} HTTP ${response.status}`)
    const data=await response.json() as any
    if(data.id!==1||data.error||!('result' in data)) throw Error(`${method}: ${data.error?.message??'Invalid response'}`)
    return data.result
  }
}
