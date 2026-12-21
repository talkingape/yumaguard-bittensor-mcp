export type Matrix=number[][]
const scale=1n<<32n
const fixedSum=(values:bigint[])=>values.reduce((total,value)=>total+value,0n)
function fixedNormalize(values:bigint[]) {
  const total=fixedSum(values)
  return values.map(value=>total?value*scale/total:0n)
}
function unsigned(value:number) {
  if(!Number.isInteger(value)||value<0||value>65535) throw Error('Expected u16')
  return BigInt(value)
}
export function fixedTempo(stakes:number[],weights:Matrix,kappa=32767) {
  const width=weights[0]?.length
  if(!width||weights.length!==stakes.length||weights.some(row=>row.length!==width)||!kappa) throw Error('Invalid fixed inputs')
  const stake=fixedNormalize(stakes.map(unsigned)),votes=weights.map(row=>fixedNormalize(row.map(unsigned)))
  const supportStake=fixedNormalize(stake),threshold=unsigned(kappa)*scale/65535n
  const consensus=votes[0].map((_,column)=>{
    const order=stake.map((_,index)=>index).sort((left,right)=>Number(votes[right][column]-votes[left][column]))
    let support=0n
    for(const index of order) {
      support+=supportStake[index]
      if(support>=threshold) return votes[index][column]
    }
    return 0n
  })
  const clipped=votes.map(row=>row.map((value,index)=>value>consensus[index]?consensus[index]:value))
  const rank=(rows:bigint[][])=>consensus.map((_,column)=>fixedSum(rows.map((row,index)=>row[column]*stake[index]/scale)))
  const raw=rank(votes),ranks=rank(clipped),incentive=fixedNormalize(ranks)
  const trust=ranks.map((value,index)=>raw[index]?value*scale/raw[index]:0n)
  const asU16=(values:bigint[])=>values.map(value=>Number(value*65535n/scale))
  return {consensus:asU16(consensus),incentive:asU16(incentive),validatorTrust:asU16(clipped.map(fixedSum)),trust:asU16(trust),
    residualQ32:Number(scale-fixedSum(incentive))/Number(scale),residualU16:1-sum(asU16(incentive))/65535}
}
export type Options={kappa?:number,beta?:number,liquid?:boolean,low?:number,high?:number,rate?:number,previousConsensus?:number[]}
export const sum=(values:number[])=>values.reduce((total,value)=>total+value,0)
export function normalize(values:number[]) {
  const total=sum(values)
  if(!Number.isFinite(total)||values.some(value=>!Number.isFinite(value)||value<0)) throw Error('Expected finite nonnegative mass')
  return values.map(value=>total?value/total:0)
}
function columns(matrix:Matrix) {
  return matrix[0].map((_,column)=>matrix.map(row=>row[column]))
}
function shares(matrix:Matrix) {return columns(columns(matrix).map(normalize))}

export function tempo(stakes:number[],weights:Matrix,prior?:Matrix,options:Options={}) {
  const {kappa=.5,beta=1,liquid=false,low=.7,high=.9,rate=.1,previousConsensus}=options
  if([kappa,beta,low,high,rate].some(value=>!Number.isFinite(value)||value<0||value>1)||!kappa||low>high||!low||!rate||typeof liquid!=='boolean') throw Error('Invalid parameters')
  const width=weights[0]?.length
  if(!width||!Array.isArray(stakes)||!sum(stakes)||[weights,prior??weights].some(matrix=>matrix.length!==stakes.length||matrix.some(row=>!Array.isArray(row)||row.length!==width))) throw Error('Invalid shape or stake')
  if(previousConsensus && (previousConsensus.length!==width||previousConsensus.some(value=>!Number.isFinite(value)||value<0||value>1))) throw Error('Invalid consensus')
  const stake=normalize(stakes), votes=weights.map(normalize)
  const consensus=columns(votes).map(column=>{
    let support=0
    for(const index of column.map((_,index)=>index).sort((left,right)=>column[right]-column[left])) {
      support+=stake[index]
      if(support>=kappa || (support>0 && kappa-support<=Number.EPSILON)) return column[index]
    }
    return 0
  })
  const clipped=votes.map(row=>row.map((value,index)=>Math.min(value,consensus[index])))
  const weighted=(matrix:Matrix)=>matrix.map((row,index)=>row.map(value=>value*stake[index]))
  const raw=columns(weighted(votes)).map(sum),rank=columns(weighted(clipped)).map(sum)
  const trust=rank.map((value,index)=>raw[index]?value/raw[index]:0)
  const incentive=normalize(rank)
  const delta=shares(weighted(votes.map((row,index)=>row.map((value,column)=>(1-beta)*value+beta*clipped[index][column]))))
  const old=prior?shares(prior):votes.map(row=>row.map(()=>0))
  const reference=previousConsensus??consensus
  const dynamic=liquid && sum(reference)>0
  const alpha=votes.map((row,index)=>row.map((value,column)=>{
    if(!dynamic) return rate
    const deviation=old[index][column]>value ? old[index][column]-value : Math.max(0,value-reference[column])
    return low+(high-low)/(1+Math.exp(-20*(deviation-.25)))
  }))
  const bonds=shares(delta.map((row,index)=>row.map((value,column)=>{
    const speed=alpha[index][column]
    return speed*value+(1-speed)*old[index][column]
  })))
  const dividends=normalize(bonds.map(row=>sum(row.map((value,index)=>value*incentive[index]))))
  return {consensus,clipped,raw,rank,trust,validatorTrust:clipped.map(sum),incentive,alpha,delta,bonds,dividends,unallocated:sum(rank)?0:1}
}

export class RevealQueue {
  delay:number
  #pending:number[][]=[]
  constructor(delay:number) {
    if(!Number.isSafeInteger(delay)||delay<0) throw Error('Invalid tempo delay')
    this.delay=delay
  }
  tick(vote:number[]) {
    this.#pending.push([...vote])
    return this.#pending.length>this.delay ? this.#pending.shift() : undefined
  }
}
