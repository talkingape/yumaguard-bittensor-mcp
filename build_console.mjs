import {mkdirSync,writeFileSync,existsSync,readFileSync} from 'node:fs'
import {audit,example,evaluator} from './src/adversarial_harness.ts'
import {sum} from './src/yuma_engine.ts'
import {probe} from './src/subtensor_probe.ts'
import {fixture,inspectSubnet,synthetic} from './src/subnet_audit.ts'

const data=[2,5,10,1000].map(audit)
const snapshots=[1,30,259].map(id=>inspectSubnet(fixture(id===259?'testnet':'finney',id)))
const maximum=Math.max(...synthetic().map(row=>row.maxDiff))
const samples=existsSync('probe.json')?JSON.parse(readFileSync('probe.json','utf8')):await probe(true)
function render() {
  const get=id=>document.getElementById(id)
  const percent=value=>(value*100).toFixed(1)+'%'
  function update(){
    const current=data[Number(get('period').value)]
    get('metrics').innerHTML=current.attacks.map(row=>`<article><b>${row.name}</b><h2>${percent(row.before)} → ${percent(row.after)}</h2><small>${row.unit}</small>
      <svg viewBox="0 0 300 24" role="img" aria-label="Baseline and defense"><rect width="${row.before*290}" height="8" fill="#ffae79"/><rect y="14" width="${row.after*290}" height="8" fill="#48debd"/></svg>${row.detail}</article>`).join('')
    get('grid').innerHTML='<tr><th>Hidden tempos</th>'+current.curve.map(row=>`<th>${row.delay}</th>`).join('')+'</tr>'+['flat','liquid','fast'].map((key,index)=>`<tr><th>${['Flat .10','Liquid .70–.90','Liquid .85–.99'][index]}</th>`+current.curve.map(row=>`<td style="background:rgba(72,222,189,${Math.max(0,1-row[key])*.48})">${row[key].toFixed(3)}</td>`).join('')+'</tr>').join('')
    get('cabal').innerHTML=`<svg viewBox="0 0 320 132"><path d="M10 5V110H310M160 5V110" stroke="#62778a" fill="none"/><polyline points="${current.cabal.map(row=>`${10+300*row.stake},${110-100*row.share}`).join(' ')}" fill="none" stroke="#48debd" stroke-width="3"/><g fill="#c2cede" font-size="11"><text x="10" y="126">0%</text><text x="135" y="126">50% stake</text><text x="280" y="126">100%</text></g></svg>`
  }
  function showSnapshot(){
    const sample=snapshots[Number(get('subnet').value??0)]
    const {audit,network,netuid,height,hash,utc,validators,count}=sample
    const {shares,nakamoto,hhi,parity,highPairs,pairs}=audit
    const entries=Object.entries(parity.errors)
    const bars=shares.map((share,index)=>`<rect x="${index*30}" y="${100-share*100}" width="24" height="${100*share}" fill="#48debd"><title>${percent(share)}</title></rect>`).join('')
    const errors=[['Float vs fixed',parity.maxDiff],...entries.map(([name,value])=>[name,value.max_abs_err])]
    const largest=Math.max(...errors.map(([,value])=>value))
    get('snapshot').innerHTML=`<small>${network.toUpperCase()} SN${netuid} · #${height} · ${utc}</small><p style="overflow-wrap:anywhere">${hash}</p>
    <h2>Nakamoto ${nakamoto} · HHI ${hhi.toFixed(4)}</h2>${validators} eligible validators / ${count} UIDs · largest share ${percent(shares[0])}
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:20px"><div>Active voting stake by rank<svg viewBox="0 0 340 110" role="img" aria-label="Descending stake shares">${bars}<path d="M0 50H340" stroke="#ffae79" stroke-dasharray="4 4"/></svg>Dashed line at 50% · ${highPairs.length}/${pairs} pairs ≥ 0.999 cosine</div>
    <div>Maximum absolute error · local scale<svg viewBox="0 0 350 110" role="img" aria-label="Parity error">${errors.map(([label,value],index)=>`<text x="0" y="${index*26+15}" font-size="12" fill="#eaf3fb">${label}</text><rect x="100" y="${index*26+4}" height="12" width="${value/largest*155}" fill="#ffae79"/><text x="265" y="${index*26+15}" font-size="12" fill="#eaf3fb">${value.toExponential(3)}</text>`).join('')}</svg>First bar compares arithmetic. Others compare fixed output with storage.</div></div>
    <table><tr><th>Chain vector</th><th>MAE</th><th>Max error</th><th>Pearson r</th></tr>${entries.map(([name,row])=>`<tr><td>${name}</td><td>${row.mae.toExponential(3)}</td><td>${row.max_abs_err.toExponential(3)}</td><td>${row.pearson?.toFixed(8)??'undefined'}</td></tr>`).join('')}</table>`
  }
  get('subnet').onchange=showSnapshot
  showSnapshot()
  get('period').onchange=update
  get('verify').onclick=()=>{
    try {
      const answer={id:example.id,picks:JSON.parse(get('picks').value),claim:Number(get('claim').value)}
      get('result').textContent=JSON.stringify(evaluator(example)('preview',answer))
    } catch(error){get('result').textContent=error.message}
  }
  update()
  get('verify').onclick()
}
mkdirSync('docs',{recursive:true})
writeFileSync('docs/index.html',`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>YumaGuard • Incentive lab</title>
<style>*{box-sizing:border-box}body{background:#091421;color:#eaf3fb;font:16px/1.5 system-ui;margin:auto;max-width:1180px;padding:4vw}h1{font-size:clamp(42px,7vw,80px);letter-spacing:-.06em;margin:0}h2{margin:.4em 0}small,output{color:#48debd}article,section{background:#122335;border:1px solid #284158;padding:20px;border-radius:14px;overflow:auto;margin-top:16px}#metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(265px,1fr));gap:12px}svg{display:block;width:100%;margin:15px 0}table{width:100%;text-align:center;border-spacing:4px}td,th{padding:9px}select,button,input{padding:9px;border-radius:6px;border:0;font:inherit;background:#ceeeeb;color:#091421;margin:4px}input{max-width:110px}button{cursor:pointer;background:#48debd}output{display:block;overflow-wrap:anywhere}p,article{color:#bacbdd}b,h2{color:white}#cabal{max-width:420px}</style>
<small>BITTENSOR / LOCAL INCENTIVE LAB</small><h1>YumaGuard</h1><p>How much can a shortcut earn? Orange shows baseline. Mint shows defense. All attacks use simulated data.</p>
<label>Leader changes every <select id="period"><option value="0">2 tempos</option><option value="1" selected>5 tempos</option><option value="2">10 tempos</option><option value="3">1,000 tempos (stable)</option></select></label>
<section><h2>Live Finney Subnet Audit &amp; Fixed-Point Parity</h2><label>Captured block <select id="subnet"><option value="0">Finney · SN1</option><option value="1">Finney · SN30</option><option value="2">Testnet · SN259</option></select></label><div id="snapshot"></div><p>Offline finalized snapshots. Similar votes alone cannot establish copying. Validator trust covers eligible voters. Miner trust is unavailable in storage. Across 23 synthetic epochs, peak float vs fixed error was ${maximum.toExponential(4)}.</p></section>
<div id="metrics"></div><section><h2>Copier dividend per stake ÷ honest dividend per stake</h2><p>Lower is better. Select the stable case to see when concealment fails.</p><table id="grid"></table></section>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:12px"><section><h2>Cabal reward share</h2><div id="cabal"></div>49% → 51% stake takes the target from 3.78% to 96.22%. Three of eight sample validators can reach half the stake.</section>
<section><h2>OptiNet / 0–1 knapsack</h2><p>Capacity 7. Items 0, 1, 2 weigh 3, 4, 5 and pay 5, 8, 9. Try a duplicate index or inflated claim.</p><label>Indices<input id="picks" value="[0,1]"></label><label>Claim<input id="claim" value="13"></label><button id="verify">Verify</button><output id="result"></output><p>Each preview starts a fresh round. MCP retains replay state.</p></section></div>
<section><h2>Subtensor / captured RPC status</h2><p>Offline view. Refresh with the CLI and rebuild.</p>${samples.map(row=>`<p>${row.network} · ${row.mode} · ${row.observedAt??'no observation'}<br>${row.reads.map(read=>`${read.method} ${read.value??read.error} (${read.ms} ms)`).join(' / ')}</p>`).join('').replaceAll('&','&amp;').replace(/<(?!\/?p>|br>)/g,'&lt;')}</section>
<script>const snapshots=${JSON.stringify(snapshots)},data=${JSON.stringify(data)},example=${JSON.stringify(example)},sum=${sum};${evaluator.toString()}\n(${render.toString()})();</script></html>`)
writeFileSync('README.md',`# YumaGuard

Run synthetic Bittensor incentive tests on Node 24, without wallets, accounts or runtime dependencies. Open docs/index.html offline or run npm run demo and npm run audit. For live read-only data use npm run probe. Refresh the console with npm run --silent probe > probe.json followed by npm run build. Without that file the builder uses a labeled synthetic fixture.

Install development dependencies with npm install, then run npm run typecheck and npm test. Start MCP with node src/mcp_server.ts from this directory. Use the absolute script path in other clients. Example client entry:

    {"mcpServers":{"yumaguard":{"command":"node","args":["/absolute/path/src/mcp_server.ts"]}}}

${['simulate_yuma_tempo — {"stakes":[8,2],"weights":[[9,1],[1,9]],"options":{"liquid":true}}','audit_subnet_mechanism — {"period":5}','sweep_hyperparameters — {"period":10}','probe_subtensor_live — {"offline":true}','evaluate_optinet_challenge — {"id":"demo-01","miner":"alice","picks":[0,1],"claim":13}','generate_audit_markdown — {}'].map(line=>'- '+line).join('\n')}

- audit_live_subnet — {"endpoint":"finney","netuid":1,"fixture":true}

## Reproduce a finalized subnet audit

    npm run audit-live -- --endpoint finney --netuid 1 --fixture
    npm run audit-live -- --endpoint finney --netuid 30
    npm run audit-live -- --endpoint testnet --netuid 259 --fixture
    npm run parity

Omit --fixture for a new finalized head on either built-in endpoint. Failures surface directly. Bundled JSON snapshots preserve block hashes, UTC, raw u16 vectors, sparse public rows, target registration heights and metadata defaults. To capture another snapshot call capture(network, netuid) from src/subtensor_storage.ts and serialize the result as fixtures/NETWORK_subnet_ID.json. The builder uses Finney 1 and 30 and Testnet 259.

The v600 reader checks v14 storage descriptors, pages sparse keys, batches reads at one hash and uses StakeWeight among active, permitted, positive-stake UIDs. HHI sums squared shares. Nakamoto counts the largest shares reaching κ. Siphon is a hypothetical 98/2 voting split. Pairwise cosine ≥ .999 is a similarity screen only. Weight commitments remain hidden until revealed.

The fixed path masks self-votes except owner and excludes targets registered at or after the last vote. BigInt implements positive Q32 division and multiplication with truncation, followed by u16 reporting. Compare consensus and incentive across all UIDs and validator trust across eligible rows. No miner Trust vector exists in these snapshots. Stored stake is quantized and public votes may differ from epoch inputs. Multi-mechanism parity, historical bond replay and dividend parity are excluded. See [epoch](https://www.bittensor.com/code/pallets/subtensor/src/epoch/run_epoch.rs) and [math](https://www.bittensor.com/code/pallets/subtensor/src/epoch/math.rs).

## Synthetic model

Pass bonds as prior and consensus as options.previousConsensus for the next epoch. Stake and rows normalize before κ clipping. Empty reward pools are unallocated. Bonds use column-normalized stake times penalized votes, then pairwise EMA and column normalization. Liquid mode approximates chain behavior with a sigmoid centered at .25 and slope 20. It uses previous consensus for rising votes in the sweep. This floating-point model omits chain masks, fixed-point rounding, drand encryption and block offsets. See [consensus](https://www.bittensor.com/docs/internals/consensus) and [liquid alpha](https://www.bittensor.com/docs/hyperparameters/liquid-alpha-enabled).

The copier submits the last public vote before reveal, giving k+1 samples of age. Four leaders rotate, stake splits 80/20, 40 warm-up and 200 measured epochs. Cabal votes mirror 98/2. Echo, UID and deadline examples are scoring policies outside consensus. Chain immunity protects registration from pruning. The local eligibility gate is experimental.

Call the OptiNet tool with {} to replace the active round with random public items and a unique ID. Each miner gets one accepted submission per active round in this process. Miner labels are unauthenticated. Plug a scorer into evaluator(instance, score). Verification recomputes mass and value in linear time and scales by total item value. It cannot certify global optimality or prevent another identity from copying an answer.

Hackathon disclosure: local prototype created during the event. No deployed subnet. Confirm prior-work disclosure and licensing before publication.
`)
writeFileSync('HACKQUEST_SUBMISSION.md',`# YumaGuard | Track 2 · Developer Tools & Infrastructure

Subnet engineers can inspect voting concentration at a finalized block, compare fixed-point predictions against stored rewards and test five scoring shortcuts. Seven MCP tools expose the workflow. No wallet is required.

At Finney block ${snapshots[0].height}, the largest active voting share was ${(100*snapshots[0].audit.shares[0]).toFixed(2)}% on SN1 versus ${(100*snapshots[1].audit.shares[0]).toFixed(2)}% on SN30. The maximum SN1 incentive discrepancy was ${snapshots[0].audit.parity.errors.incentive.max_abs_err.toExponential(3)}. Bundled snapshots let judges reproduce the comparison without RPC access. Similarity alone cannot identify copying.

The default simulation cuts relative copier dividends from ${data[1].attacks[0].before.toFixed(3)} to ${data[1].attacks[0].after.toFixed(3)}. Stable scores erase that advantage. These are scenario results and do not predict real payouts.

## Go to market

Reach subnet teams through open-source validator templates and reproducible issue reports. Pilot the suite with maintainers and measure setup time, regressions caught and repeat usage. Keep the local runner free. Offer paid hosted comparisons and private CI history after validating demand.

## Walkthrough

- 0–20s • Compare SN1 and SN30 at the same block. Point to the largest stake share and the measured incentive error.
- 20–45s • Switch to stable weights and explain parity. Cross the 50% cabal threshold.
- 45–70s • Verify [0,1], forge the claim, then repeat the accepted MCP request to show replay rejection.
- 70–90s • Run the probe and export the Markdown audit. Distinguish chain connectivity from modeled rewards.

## Before submission

Add public licensed repository, working project URL, demo and pitch link, contact details, confirmed payout wallet and prior-work disclosure. This prototype was built during the hackathon. Confirm all declarations with the entrant.

## Alternative Track 1 route

Choose only one project. To switch, implement authenticated miner and validator transport, bind assignments to rounds, benchmark solver quality, obtain test TAO, deploy a live subnet and supply its Testnet NetUID. No subnet has been deployed.
`)
