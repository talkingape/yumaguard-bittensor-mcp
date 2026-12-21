# YumaGuard

- **Live Interactive Lab (GitHub Pages):** https://talkingape.github.io/yumaguard-bittensor-mcp/
- **Demo & Pitch Video (YouTube):** https://youtu.be/vPeQBQ0O_as
- **Release Backup (`v0.1.0`):** https://github.com/talkingape/yumaguard-bittensor-mcp/releases/tag/v0.1.0
- **License:** MIT (`LICENSE`)

Run synthetic Bittensor incentive tests on Node 24, without wallets, accounts or runtime dependencies. Open `docs/index.html` offline (or the live Pages URL above) or run `npm run demo` and `npm run audit`. For live read-only data use `npm run probe`. Refresh the console with `npm run --silent probe > probe.json` followed by `npm run build`. Without that file the builder uses a labeled synthetic fixture.

Install development dependencies with npm install, then run npm run typecheck and npm test. Start MCP with node src/mcp_server.ts from this directory. Use the absolute script path in other clients. Example client entry:

    {"mcpServers":{"yumaguard":{"command":"node","args":["/absolute/path/src/mcp_server.ts"]}}}

- simulate_yuma_tempo — {"stakes":[8,2],"weights":[[9,1],[1,9]],"options":{"liquid":true}}
- audit_subnet_mechanism — {"period":5}
- sweep_hyperparameters — {"period":10}
- probe_subtensor_live — {"offline":true}
- evaluate_optinet_challenge — {"id":"demo-01","miner":"alice","picks":[0,1],"claim":13}
- generate_audit_markdown — {}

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
