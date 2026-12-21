import {audit,markdown} from './adversarial_harness.ts'
import {probe} from './subtensor_probe.ts'
import {liveAudit,synthetic} from './subnet_audit.ts'
import {parseArgs} from 'node:util'

switch(process.argv[2]) {
  case 'demo': console.log(JSON.stringify(audit(),null,2)); break
  case 'audit': console.log(markdown()); break
  case 'probe': console.log(JSON.stringify(await probe(process.argv.includes('--offline')))); break
  case 'audit-live': {
    const {values}=parseArgs({args:process.argv.slice(3),options:{netuid:{type:'string'},endpoint:{type:'string'},fixture:{type:'boolean'}}})
    console.log(JSON.stringify(await liveAudit(values.endpoint,Number(values.netuid??1),values.fixture),null,2))
    break
  }
  case 'parity': console.log(JSON.stringify(synthetic(),null,2));break
  default: console.error('Use demo, audit, probe [--offline], parity or audit-live [--endpoint finney|testnet] [--netuid N] [--fixture]'); process.exitCode=1
}
