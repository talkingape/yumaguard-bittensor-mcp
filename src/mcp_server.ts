import {createInterface} from 'node:readline'
import {tempo} from './yuma_engine.ts'
import {audit,sweep,evaluator,example,markdown,challenge} from './adversarial_harness.ts'
import {probe} from './subtensor_probe.ts'
import {liveAudit} from './subnet_audit.ts'

const vector={type:'array',items:{type:'number',minimum:0},minItems:1}
const matrix={type:'array',items:vector,minItems:1}
const period={type:'integer',minimum:1,description:'Tempos between leader changes. Default 5.'}
const fraction={type:'number',minimum:0,maximum:1}
const flag={type:'boolean'}
const schema=(properties:object,required:string[]=[])=>({type:'object',properties,required,additionalProperties:false})
const tools=[
  {name:'simulate_yuma_tempo',description:'Run a single epoch. Rows are validators and columns are miners.',inputSchema:schema({stakes:vector,weights:matrix,prior:matrix,options:schema({kappa:fraction,beta:fraction,liquid:flag,low:fraction,high:fraction,rate:fraction,previousConsensus:vector})},['stakes','weights'])},
  {name:'audit_subnet_mechanism',description:'Compare five synthetic baseline and defense scenarios.',inputSchema:schema({period})},
  {name:'sweep_hyperparameters',description:'Compare copier payout ratios over delays and EMA settings.',inputSchema:schema({period})},
  {name:'probe_subtensor_live',description:'Read two fixed HTTPS endpoints or request fixtures.',inputSchema:schema({offline:flag})},
  {name:'evaluate_optinet_challenge',description:'Call with {} to issue a fresh instance. Submit miner, id, picks and claim. Initial demo-01 accepts [0,1] with claim 13.',inputSchema:schema({miner:{type:'string'},id:{type:'string'},picks:{type:'array',items:{type:'integer',minimum:0}},claim:{type:'integer',minimum:0}})},
  {name:'generate_audit_markdown',description:'Render the synthetic audit as Markdown.',inputSchema:schema({period})},
  {name:'audit_live_subnet',description:'Audit a finalized subnet or use a bundled fixture (Finney 1, 30 or Testnet 259). High cosine is descriptive only.',inputSchema:schema({netuid:{type:'integer',minimum:1,maximum:65535},endpoint:{type:'string',enum:['finney','testnet']},fixture:flag})}
]
let evaluate=evaluator(example)
function call(name:string,args:any) {
  const tool=tools.find(entry=>entry.name===name)
  if(!tool||!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(key=>!Object.hasOwn(tool.inputSchema.properties,key))) throw Error('Invalid tool or arguments')
  switch(name) {
    case 'simulate_yuma_tempo': return tempo(args.stakes,args.weights,args.prior,args.options)
    case 'audit_subnet_mechanism': return audit(args.period)
    case 'sweep_hyperparameters': return sweep(args.period)
    case 'probe_subtensor_live':
      if(args.offline!==undefined && typeof args.offline!=='boolean') throw Error('Expected boolean')
      return probe(args.offline)
    case 'evaluate_optinet_challenge': {
      if(Object.keys(args).length) return evaluate(args.miner,args)
      const instance=challenge()
      evaluate=evaluator(instance)
      return instance
    }
    case 'generate_audit_markdown': return markdown(args.period)
    case 'audit_live_subnet': return liveAudit(args.endpoint,args.netuid,args.fixture)
  }
}
const versions=['2025-11-25','2025-06-18','2025-03-26','2024-11-05']
for await(const line of createInterface({input:process.stdin})) {
  let request
  try {request=JSON.parse(line)} catch {console.log(JSON.stringify({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}}));continue}
  const {id,method,params}=request??{}
  const send=(body:object)=>console.log(JSON.stringify({jsonrpc:'2.0',id:id??null,...body}))
  if(request?.jsonrpc!=='2.0'||typeof method!=='string'){send({error:{code:-32600,message:'Invalid request'}});continue}
  if(id===undefined) continue
  switch(method) {
    case 'initialize': send({result:{protocolVersion:versions.includes(params?.protocolVersion)?params.protocolVersion:versions[0],capabilities:{tools:{}},serverInfo:{name:'YumaGuard',version:'0.1.0'}}});break
    case 'ping': send({result:{}});break
    case 'tools/list': send({result:{tools}});break
    case 'tools/call':
      try {
        const data=await call(params?.name,params?.arguments??{})
        send({result:{content:[{type:'text',text:typeof data==='string'?data:JSON.stringify(data)}]}})
      } catch(error:any) {send({result:{isError:true,content:[{type:'text',text:error.message}]}})}
      break
    default: send({error:{code:-32601,message:'Method not found'}})
  }
}
