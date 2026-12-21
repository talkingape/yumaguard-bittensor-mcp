import test from 'node:test'
import assert from 'node:assert/strict'
import {twox128,xxhash64,blakeNetuid,compact,vector,u16,key,metadataDefaults} from '../src/subtensor_storage.ts'
import {fixedTempo} from '../src/yuma_engine.ts'
import {fixture,inspectSubnet,liveAudit,synthetic,compare} from '../src/subnet_audit.ts'

test('System storage prefix',()=>assert.equal(twox128('System'),'26aa394eea5630e07c48ae0c9558cef7'))
test('Account storage prefix',()=>assert.equal(twox128('Account'),'b99d880ec681799c0cf30e8886371da9'))
test('xxhash64 empty',()=>assert.equal(xxhash64(Buffer.alloc(0)).readBigUInt64LE(),0xef46db3751d8e999n))
test('BLAKE2b-128 netuid LE',()=>assert.equal(blakeNetuid(1),'ead9a09ae23f059006f2bea50e245ff4'))
test('Blake2_128Concat includes original netuid',()=>assert.ok(key('LiquidAlphaOn',1).endsWith('ead9a09ae23f059006f2bea50e245ff40100')))
test('identity u16',()=>assert.equal(u16(259),'0301'))
test('metadata version rejected',()=>assert.throws(()=>metadataDefaults(Buffer.from('meta\x0f')),/v14/))
test('SCALE compact 63',()=>assert.deepEqual(compact(Buffer.of(252)),[63,1]))
test('SCALE compact 256',()=>assert.deepEqual(compact(Buffer.of(1,4)),[256,2]))
test('SCALE compact 16384',()=>assert.deepEqual(compact(Buffer.of(2,0,1,0)),[16384,4]))
test('SCALE u16 vector',()=>assert.deepEqual(vector(Buffer.of(8,255,255,3,1),2),[65535,259]))
test('SCALE truncated vector',()=>assert.throws(()=>vector(Buffer.of(8,1,0),2)))
test('SCALE invalid bool',()=>assert.throws(()=>vector(Buffer.of(4,2),1)))
test('u16 domain',()=>assert.throws(()=>fixedTempo([1],[[65536]])))
test('Q32 truncates equal halves',()=>assert.deepEqual(fixedTempo([1],[[1,1]]).incentive,[32767,32767]))
test('Q32 clips at stake majority',()=>assert.deepEqual(fixedTempo([80,20],[[1,0],[0,1]]).consensus,[65535,0]))
test('Q32 monotone siphon at 1% increments',()=>{
  let previous=0
  for(let stake=0;stake<=100;stake++) {
    const current=fixedTempo([100-stake,stake],[[98,2],[2,98]]).incentive[1]
    assert.ok(current>=previous)
    previous=current
  }
})
test('rotation and threshold arithmetic bounds',()=>{
  const rows=synthetic()
  assert.equal(rows.length,23)
  assert.ok(rows.every(row=>row.maxDiff<=1/65535+1e-15&&row.residualQ32<=4/2**32&&row.residualU16<=4/65535))
  assert.ok(rows[0].target<.04&&rows[1].target===32767/65535&&rows[2].target>.96)
})
test('unknown endpoint never fetched',async()=>assert.rejects(liveAudit('https://invalid.example'),/Invalid/))
test('constant Pearson is undefined',()=>assert.equal(compare([1,1],[1,2]).pearson,null))
const first=fixture('finney',1),other=fixture('finney',30),testing=fixture('testnet',259)
test('finalized block identity',()=>{
  assert.equal(first.hash,other.hash)
  assert.equal(first.hash,'0x97d81a467d0cebd7480709395a1aa11a83f3a105adbb113a97d4c59e241328d8')
  assert.equal(first.height,9766797)
})
for(const sample of [first,other,testing]) test(`complete vectors for ${sample.netuid}`,()=>{
  for(const name of ['Consensus','Incentive','Dividends','StakeWeight','ValidatorTrust','Active','ValidatorPermit','LastUpdate']) assert.equal(sample[name].length,sample.SubnetworkN)
  assert.ok(Object.keys(sample.Weights).length&&Object.keys(sample.Bonds).length)
  assert.equal(sample.specVersion,600)
})
test('SN1 nonzero chain error',()=>{
  const {audit}=inspectSubnet(first)
  assert.equal(audit.nakamoto,1)
  assert.equal(audit.pairs,28)
  assert.equal(audit.highPairs.length,28)
  assert.ok(Math.abs(audit.hhi-.6229251148270762)<1e-12)
  assert.equal(Math.round(audit.parity.errors.incentive.max_abs_err*65535),6)
  assert.equal(Math.round(audit.parity.errors.validatorTrust.max_abs_err*65535),35)
})
test('SN30 owner diagonal retained',()=>{
  const {audit}=inspectSubnet(other)
  assert.equal(audit.nakamoto,2)
  assert.equal(other.ownerSelfUid,48)
  assert.equal(audit.parity.errors.incentive.max_abs_err,0)
  assert.ok(inspectSubnet({...other,ownerSelfUid:null}).audit.parity.errors.incentive.max_abs_err>0)
})
test('Testnet 259 eligible pair',()=>assert.equal(inspectSubnet(testing).audit.pairs,1))
test('no eligible voters is explicitly unavailable',()=>assert.equal(inspectSubnet({...first,Active:first.Active.map(()=>0)}).audit,null))
test('multi mechanism parity withheld',()=>assert.equal(inspectSubnet({...other,MechanismCountCurrent:2}).audit.parity,null))
