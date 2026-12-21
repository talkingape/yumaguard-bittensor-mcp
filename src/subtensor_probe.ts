const endpoints = {Finney:'https://entrypoint-finney.opentensor.ai:443',Testnet:'https://test.finney.opentensor.ai:443'}
const methods = ['system_chain','chain_getHeader','state_getRuntimeVersion'] as const

async function read(url:string, method:typeof methods[number], id:number) {
  const start = performance.now()
  try {
    const response = await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(6500),
      headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id,method,params:[]})})
    if (!response.ok) throw Error(`HTTP ${response.status}`)
    const data = await response.json() as any
    if(data.id!==id || data.jsonrpc!=='2.0' || data.error) throw Error(data.error?.message ?? 'Invalid envelope')
    const result=data.result
    const value=method==='system_chain' ? result : method==='chain_getHeader' ?
      (/^0x[0-9a-f]+$/i.test(result?.number) ? Number(result.number) : NaN) : result?.specVersion
    if(method==='system_chain' ? typeof value!=='string'||!value : !Number.isSafeInteger(value)||value<0) throw Error('Invalid result')
    return {method,ms:Math.round(performance.now()-start),value}
  } catch(error:any) {
    return {method,ms:Math.round(performance.now()-start),error:String(error.cause?.code ?? error.message)}
  }
}

export async function probe(offline=false) {
  return Promise.all(Object.entries(endpoints).map(async ([network,url])=>{
    const reads=offline ? [] : await Promise.all(methods.map((method,index)=>read(url,method,index+1)))
    const live=reads.length===3 && reads.every(row=>'value' in row)
    return {network,url,mode:live?'live':'offline fixture',observedAt:offline?null:new Date().toISOString(),reads,
      fixture:live?null:{chain:`Synthetic ${network}`,height:0,specVersion:0}}
  }))
}
