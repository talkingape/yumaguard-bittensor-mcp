import {readFileSync} from 'node:fs'
import {capture,endpoints,type Network,type Snapshot} from './subtensor_storage.ts'
import {fixedTempo,normalize,sum,tempo,type Matrix} from './yuma_engine.ts'
import {siphon} from './adversarial_harness.ts'

const metrics=['consensus','incentive','validatorTrust'] as const
const proportions=(values:number[])=>values.map(value=>value/65535)
export function compare(actual:number[],expected:number[]) {
  if(!actual.length||actual.length!==expected.length) throw Error('Unequal vectors')
  const center=(values:number[])=>{
    const mean=sum(values)/values.length
    return values.map(value=>value-mean)
  }
  const left=center(actual),right=center(expected)
  const errors=actual.map((value,index)=>Math.abs(value-expected[index]))
  const denominator=Math.hypot(...left)*Math.hypot(...right)
  const correlation=sum(left.map((value,index)=>value*right[index]))/denominator
  return {mae:sum(errors)/errors.length,max_abs_err:Math.max(...errors),pearson:denominator?Math.max(-1,Math.min(1,correlation)):null}
}
function parity(stakes:number[],weights:Matrix,kappa:number) {
  const fixed=fixedTempo(stakes,weights,kappa),floating=tempo(stakes,weights,undefined,{kappa:kappa/65535})
  const maxDiff=Math.max(...metrics.map(name=>compare(proportions(fixed[name]),floating[name]).max_abs_err))
  return {fixed,maxDiff,floatResidual:1-sum(floating.incentive)}
}
export function synthetic() {
  const cases=[49,50,51].map(percent=>{
    const result=parity([100-percent,percent],[[98,2],[2,98]],32767)
    return {label:`${percent}%`,...result}
  })
  const vote=(tick:number)=>Array.from({length:4},(_,index)=>index===Math.floor(tick/5)%4?94:2)
  for(let tick=20;tick<40;tick++) cases.push({label:`rotation ${tick}`, ...parity([80,20],[vote(tick),vote(tick-4)],32767)})
  return cases.map(({label,fixed,maxDiff,floatResidual})=>({label,maxDiff,floatResidual,residualQ32:fixed.residualQ32,residualU16:fixed.residualU16,target:fixed.incentive[1]/65535}))
}
export function inspectSubnet(data:Snapshot) {
  const {network,netuid,height,hash,utc,SubnetworkN:count,Kappa,StakeWeight,Active,ValidatorPermit,Weights}=data
  const uids=StakeWeight.flatMap((stake,uid)=>stake&&Active[uid]&&ValidatorPermit[uid]?[uid]:[])
  const stakes=uids.map(uid=>StakeWeight[uid])
  const rows=uids.map(uid=>{
    const row=Array<number>(count).fill(0)
    for(const [target,value] of Weights[uid]??[]) {
      if(target>=count||target===uid&&uid!==data.ownerSelfUid||data.LastUpdate[uid]<=data.registration[target]) continue
      row[target]=value
    }
    return row
  })
  const shares=normalize(stakes).sort((left,right)=>right-left)
  const threshold=Kappa/65535
  const base={network,netuid,height,hash,utc,count,tempo:data.Tempo,Kappa,commitReveal:data.CommitRevealWeightsEnabled,liquid:data.LiquidAlphaOn,alpha:data.AlphaValues,defaulted:data.defaulted,
    mechanismCount:data.MechanismCountCurrent,weights:Object.keys(Weights).length,bonds:Object.keys(data.Bonds).length,validators:uids.length,stakeMass:sum(stakes),votingRows:rows.filter(row=>sum(row)>0).length}
  if(!stakes.length) return {...base,audit:null}
  let support=0
  const nakamoto=shares.findIndex(share=>(support+=share)>=threshold)+1
  const hhi=sum(shares.map(share=>share**2))
  const norms=rows.map(row=>Math.hypot(...row))
  const similarities:number[]=[]
  const highPairs:number[][]=[]
  for(let left=0;left<rows.length;left++) for(let right=0;right<left;right++) {
    if(!norms[left]||!norms[right]) continue
    const cosine=Math.min(1,sum(rows[left].map((value,index)=>value*rows[right][index]))/(norms[left]*norms[right]))
    similarities.push(cosine)
    if(cosine>=.999) highPairs.push([uids[right],uids[left],cosine])
  }
  const concentration={nakamoto,hhi,shares,topOneSiphon:siphon(shares[0],threshold),topKSiphon:siphon(support,threshold),pairs:similarities.length,
    meanCosine:similarities.length?sum(similarities)/similarities.length:null,highPairs}
  if(!base.votingRows||base.mechanismCount!==1) return {...base,audit:{...concentration,parity:null}}
  const {fixed,maxDiff,floatResidual}=parity(stakes,rows,Kappa)
  const chain={consensus:data.Consensus,incentive:data.Incentive,validatorTrust:uids.map(uid=>data.ValidatorTrust[uid])}
  const errors=Object.fromEntries(metrics.map(name=>[name,compare(proportions(fixed[name]),proportions(chain[name]))]))
  return {...base,audit:{...concentration,parity:{maxDiff,floatResidual,residualQ32:fixed.residualQ32,residualU16:fixed.residualU16,errors,minerTrustModelOnly:fixed.trust}}}
}
export function fixture(network:Network,id:number) {
  if(!Object.hasOwn(endpoints,network)||!Number.isInteger(id)) throw Error('Invalid fixture')
  const data:Snapshot=JSON.parse(readFileSync(new URL(`../fixtures/${network}_subnet_${id}.json`,import.meta.url),'utf8'))
  if(data.network!==network||data.netuid!==id) throw Error('Fixture mismatch')
  return data
}
export async function liveAudit(endpoint='finney',netuid=1,offline=false) {
  const network=(Object.keys(endpoints) as Network[]).find(name=>endpoint===name||endpoint===endpoints[name])
  if(!network||!Number.isInteger(netuid)||netuid<1||netuid>65535||typeof offline!=='boolean') throw Error('Invalid endpoint, netuid or fixture mode')
  const data=offline?fixture(network,netuid):await capture(network,netuid)
  return {source:offline?'fixture':'live',...inspectSubnet(data)}
}
