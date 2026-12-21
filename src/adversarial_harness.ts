import {randomInt,randomUUID} from 'node:crypto'
import {tempo,RevealQueue,sum,normalize,type Matrix} from './yuma_engine.ts'

export function copying(delay:number,liquid:boolean,period=5,low=.7,high=.9) {
  if(!Number.isInteger(period)||period<1||!Number.isInteger(delay)||delay<0||delay>32) throw Error('Invalid sweep')
  const honest=new RevealQueue(delay),copier=new RevealQueue(delay)
  let publicVote=[0,0,0,0],bonds:Matrix|undefined,previousConsensus:number[]|undefined
  let total=0
  for(let tick=0;tick<240+delay;tick++) {
    const vote=publicVote.map((_,index)=>index===Math.floor(tick/period)%4?.94:.02)
    const copied=copier.tick(publicVote),revealed=honest.tick(vote)
    if(!revealed||!copied) continue
    publicVote=revealed
    const result=tempo([.8,.2],[revealed,copied],bonds,{liquid,low,high,previousConsensus})
    bonds=result.bonds
    previousConsensus=result.consensus
    if(tick>=40+delay) total+=result.dividends[1]
  }
  const share=total/200
  return {delay,liquid,share,ratio:4*share/(1-share)}
}
export function sweep(period=5) {
  return Array.from({length:7},(_,delay)=>({delay,flat:copying(delay,false,period).ratio,
    liquid:copying(delay,true,period).ratio,fast:copying(delay,true,period,.85,.99).ratio}))
}
export function siphon(stake:number,kappa=.5) {
  return tempo([1-stake,stake],[[.98,.02],[.02,.98]],undefined,{kappa}).incentive[1]
}
export function echo(outputs:string[]) {
  const counts=new Map<string,number>()
  for(const output of outputs) counts.set(output,(counts.get(output)??0)+1)
  const information=outputs.map(output=>-Math.log2(counts.get(output)!/outputs.length))
  return {entropy:sum(information)/outputs.length,rewards:normalize(information)}
}
export function split(uids:number,age:number,budget:number,fee:number,immunity:number) {
  const admitted=age>=immunity?Math.min(uids,Math.floor(budget/fee)):0
  return admitted/(9+admitted)
}
export function latency(scores:number[],times:number[],deadline:number) {
  return sum(scores.map((score,index)=>times[index]<=deadline?score:0))/scores.length
}
export function audit(period=5) {
  const curve=sweep(period)
  const cabal=[0,.1,.25,.4,.49,.5,.51,.6,.75,.9,1].map(stake=>({stake,share:siphon(stake)}))
  const peers=[.19,.17,.15,.14,.11,.09,.08,.07]
  const plagiarism=echo(['same','same','same','other','third'])
  const times=Array.from({length:100},(_,index)=>index<90?100:1500)
  const attacks=[
    {name:'Weight copying',before:curve[0].flat,after:curve[3].liquid,unit:'relative dividend per stake',detail:'Flat EMA vs liquid with 3 hidden tempos. A ratio of 1 means parity.'},
    {name:'Cabal at 49%',before:.51*.02+.49*.98,after:siphon(.49),unit:'miner share',detail:'Raw stake vote vs clipped incentive. Majority control can reverse the result.'},
    {name:'Echo cluster',before:.6,after:sum(plagiarism.rewards.slice(0,3)),unit:'cluster share',detail:'Three matching outputs among five equal scores. Surprisal can punish honest ties.'},
    {name:'UID splitting',before:8/17,after:split(8,4,2,1,3),unit:'reward share',detail:'Nine peers, eight aliases, two fee units. Local age gate of three tempos, independent of chain immunity.'},
    {name:'Tail gaming',before:1,after:latency(times.map(()=>1),times,500),unit:'mean score',detail:'Ten late replies in 100. Count missed 500 ms deadlines as zero instead of dropping them.'}]
  return {period,curve,cabal,attacks,entropy:plagiarism.entropy,peers,nakamoto:peers.findIndex((_,index)=>sum(peers.slice(0,index+1))>=.5)+1}
}
export function markdown(period=5) {
  const result=audit(period)
  return [`# YumaGuard · ${period} tempos per leader`, '', '| Scenario | Baseline | Defense | Metric |','|---|---:|---:|---|',
    ...result.attacks.map(row=>`| ${row.name} | ${row.before.toFixed(4)} | ${row.after.toFixed(4)} | ${row.unit} |`),
    '',...result.attacks.map(row=>`- ${row.detail}`),`Synthetic Nakamoto coefficient at 50% = ${result.nakamoto}.`].join('\n')
}

export const example={id:'demo-01',capacity:7,items:[{mass:3,value:5},{mass:4,value:8},{mass:5,value:9}]}
export function challenge(size=16) {
  if(!Number.isInteger(size)||size<1||size>10000) throw Error('Invalid size')
  return {id:randomUUID(),capacity:size*3,items:Array.from({length:size},()=>({mass:randomInt(1,11),value:randomInt(1,51)}))}
}
export type Answer={id:string,picks:number[],claim:number}
export function evaluator(instance:typeof example,score=(value:number,total:number)=>value/total) {
  const used=new Set<string>()
  const total=sum(instance.items.map(item=>item.value))
  return (miner:string,answer:Answer)=>{
    if(!miner||typeof miner!=='string'||answer.id!==instance.id||used.has(miner)) throw Error('Wrong challenge or replay')
    if(!Array.isArray(answer.picks)||answer.picks.length>instance.items.length) throw Error('Invalid selection')
    const seen=new Uint8Array(instance.items.length)
    let mass=0,value=0
    for(const index of answer.picks) {
      if(!Number.isInteger(index)||index<0||index>=seen.length||seen[index]) throw Error('Invalid item')
      seen[index]=1
      mass+=instance.items[index].mass
      value+=instance.items[index].value
    }
    if(mass>instance.capacity||value!==answer.claim) throw Error('Overweight or false objective')
    used.add(miner)
    return {mass,value,score:score(value,total)}
  }
}
