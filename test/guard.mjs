import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {tempo,RevealQueue,sum} from '../src/yuma_engine.ts'
import {audit,copying,split,echo,latency,siphon,evaluator,example,challenge} from '../src/adversarial_harness.ts'

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,`${actual} != ${expected}`)
const weights=[[9,1],[1,9]],stakes=[8,2],result=tempo(stakes,weights)
test('κ support',()=>assert.deepEqual(result.consensus,[.9,.1]))
test('clip minority',()=>assert.deepEqual(result.clipped[1],[.1,.1]))
test('rank',()=>near(result.rank[0],.74))
test('trust',()=>near(result.trust[1],.1/.26))
test('validator trust',()=>near(result.validatorTrust[1],.2))
test('beta zero',()=>near(tempo(stakes,weights,undefined,{beta:0}).delta[1][1],.18/.26))
test('bond EMA',()=>near(tempo([1,1],[[1],[1]],[[1],[0]]).bonds[0][0],.95))
test('empty consensus reserves both pools',()=>{
  const empty=tempo([1,1,1],[[1,0,0],[0,1,0],[0,0,1]])
  assert.equal(empty.unallocated,1)
  assert.equal(sum(empty.incentive)+sum(empty.dividends),0)
})
test('liquid bounds and differentiation',()=>{
  const rates=tempo(stakes,weights,undefined,{liquid:true}).alpha.flat()
  assert.ok(rates.every(rate=>rate>=.7&&rate<=.9)&&Math.max(...rates)>Math.min(...rates))
})
test('100 epochs conserve each pool and bond column',()=>{
  let prior
  for(let tick=0;tick<100;tick++) {
    const round=tempo([1,2,3],[[tick,1],[1,100-tick],[2,3]],prior,{liquid:true})
    prior=round.bonds
    for(const vector of [round.dividends,round.incentive,...[0,1].map(column=>prior.map(row=>row[column]))]) {
      near(sum(vector),1)
      assert.ok(vector.every(value=>Number.isFinite(value)&&value>=0))
    }
  }
})
for(const [label,args] of Object.entries({negative:[[-1,2],weights],zero:[[0,0],weights],ragged:[stakes,[[1],[1,2]]],infinite:[stakes,[[Infinity],[1]]],nan:[stakes,[[NaN],[1]]],bounds:[stakes,weights,undefined,{low:1,high:.9}],kappa:[stakes,weights,undefined,{kappa:0}]})) test(`reject ${label}`,()=>assert.throws(()=>tempo(...args)))
test('zero delay',()=>assert.deepEqual(new RevealQueue(0).tick([1]),[1]))
test('exact lag and immutable commit',()=>{
  const queue=new RevealQueue(3),vote=[7]
  assert.equal(queue.tick(vote),undefined)
  vote[0]=8
  assert.equal(queue.tick(vote),undefined)
  assert.equal(queue.tick(vote),undefined)
  assert.deepEqual(queue.tick(vote),[7])
  assert.deepEqual(queue.tick(vote),[8])
})
test('delay suppression',()=>assert.ok(copying(0,false).ratio-copying(3,false).ratio>.2))
test('liquid suppression',()=>assert.ok(copying(3,true).ratio<copying(3,false).ratio*.5))
test('static negative control',()=>near(copying(3,true,1000).ratio,1))
test('monotone across 101 shares',()=>{
  for(let index=1;index<=100;index++) assert.ok(siphon(index/100)>=siphon((index-1)/100))
})
test('majority breakpoint',()=>assert.ok(siphon(.49)<.04&&siphon(.51)>.96))
test('Nakamoto',()=>assert.equal(audit().nakamoto,3))
test('echo penalty',()=>assert.ok(echo(['copy','copy','new']).rewards[2]>.5))
test('age threshold',()=>assert.equal(split(8,2,8,1,3),0))
test('budget cap',()=>near(split(8,3,2,1,3),2/11))
test('inclusive deadline',()=>near(latency([1,1],[500,501],500),.5))
const answer={id:example.id,picks:[0,1],claim:13}
test('fresh public items',()=>{
  const task=challenge()
  assert.notEqual(task.id,challenge().id)
  assert.deepEqual(Object.keys(task),['id','capacity','items'])
})
test('exact objective and scoring hook',()=>assert.deepEqual(evaluator(example,value=>value)('alice',answer),{mass:7,value:13,score:13}))
for(const [label,patch] of Object.entries({duplicate:{picks:[0,0],claim:10},outside:{picks:[3]},fraction:{picks:[.5]},overweight:{picks:[1,2],claim:17},forgery:{claim:14},stale:{id:'old'}})) test(`reject ${label}`,()=>assert.throws(()=>evaluator(example)('alice',{...answer,...patch})))
test('replay scoped to identity',()=>{
  const verify=evaluator(example)
  verify('alice',answer)
  assert.throws(()=>verify('alice',answer),/replay/)
  assert.equal(verify('bob',answer).value,13)
})
test('MCP stdio handshake, seven calls, replay and invalid method',()=>{
  const calls={simulate_yuma_tempo:{stakes,weights},audit_subnet_mechanism:{},sweep_hyperparameters:{},probe_subtensor_live:{offline:true},evaluate_optinet_challenge:{miner:'client',...answer},generate_audit_markdown:{},audit_live_subnet:{endpoint:'finney',netuid:1,fixture:true}}
  const messages=[{method:'initialize',params:{protocolVersion:'2025-03-26'}},{method:'notifications/initialized'},{method:'tools/list'},...Object.entries(calls).map(([name,args])=>({method:'tools/call',params:{name,arguments:args}})),{method:'tools/call',params:{name:'evaluate_optinet_challenge',arguments:calls.evaluate_optinet_challenge}},{method:'bad'}]
  const input=messages.map((message,index)=>JSON.stringify({jsonrpc:'2.0',id:index===1?undefined:index,...message})).join('\n')+'\n'
  const child=spawnSync(process.execPath,['src/mcp_server.ts'],{input,encoding:'utf8',timeout:10000})
  assert.equal(child.status,0,child.stderr)
  const rows=child.stdout.trim().split('\n').map(line=>JSON.parse(line))
  assert.equal(rows[0].result.protocolVersion,'2025-03-26')
  assert.deepEqual(rows[1].result.tools.map(tool=>tool.name),Object.keys(calls))
  const text=rows.slice(2,9).map((row,index)=>{assert.equal(row.id,index+3);assert.ok(!row.result.isError);return row.result.content[0].text})
  near(JSON.parse(text[0]).rank[0],.74)
  assert.equal(JSON.parse(text[1]).attacks.length,5)
  assert.equal(JSON.parse(text[2]).length,7)
  assert.equal(JSON.parse(text[3])[0].mode,'offline fixture')
  assert.equal(JSON.parse(text[4]).value,13)
  assert.match(text[5],/YumaGuard/)
  assert.equal(JSON.parse(text[6]).audit.nakamoto,1)
  assert.equal(JSON.parse(text[6]).height,9766797)
  assert.equal(rows[9].result.isError,true)
  assert.equal(rows[10].error.code,-32601)
})
test('VM DOM interaction',()=>{
  const html=readFileSync('docs/index.html','utf8')
  const nodes=Object.fromEntries([...html.matchAll(/id="(\w+)"/g)].map(match=>[match[1],{}]))
  nodes.period.value='1';nodes.picks.value='[0,1]';nodes.claim.value='13'
  runInNewContext(html.match(/<script>([\s\S]+)<\/script>/)[1],{document:{getElementById:id=>nodes[id]}})
  assert.match(nodes.result.textContent,/"value":13/)
  assert.match(nodes.snapshot.innerHTML,/Nakamoto 1 · HHI 0.6229/)
  nodes.subnet.value='1';nodes.subnet.onchange()
  assert.match(nodes.snapshot.innerHTML,/Nakamoto 2 · HHI 0.3085/)
  assert.match(nodes.snapshot.innerHTML,/validatorTrust/)
  nodes.subnet.value='2';nodes.subnet.onchange()
  assert.match(nodes.snapshot.innerHTML,/TESTNET SN259/)
  assert.match(nodes.grid.innerHTML,/0.244/)
  nodes.period.value='3';nodes.period.onchange()
  assert.match(nodes.grid.innerHTML,/1.000/)
  nodes.claim.value='14';nodes.verify.onclick()
  assert.match(nodes.result.textContent,/false objective/)
})
