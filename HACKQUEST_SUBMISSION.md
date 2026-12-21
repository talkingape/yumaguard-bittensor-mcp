# YumaGuard | Track 2 · Developer Tools & Infrastructure

Subnet engineers can inspect voting concentration at a finalized block, compare fixed-point predictions against stored rewards and test five scoring shortcuts. Seven MCP tools expose the workflow. No wallet is required.

At Finney block 9766797, the largest active voting share was 77.87% on SN1 versus 40.31% on SN30. The maximum SN1 incentive discrepancy was 9.155e-5. Bundled snapshots let judges reproduce the comparison without RPC access. Similarity alone cannot identify copying.

The default simulation cuts relative copier dividends from 0.892 to 0.244. Stable scores erase that advantage. These are scenario results and do not predict real payouts.

## Go to market

Reach subnet teams through open-source validator templates and reproducible issue reports. Pilot the suite with maintainers and measure setup time, regressions caught and repeat usage. Keep the local runner free. Offer paid hosted comparisons and private CI history after validating demand.

## Walkthrough

- 0–20s • Compare SN1 and SN30 at the same block. Point to the largest stake share and the measured incentive error.
- 20–45s • Switch to stable weights and explain parity. Cross the 50% cabal threshold.
- 45–70s • Verify [0,1], forge the claim, then repeat the accepted MCP request to show replay rejection.
- 70–90s • Run the probe and export the Markdown audit. Distinguish chain connectivity from modeled rewards.

## Submission Links & Disclosure

- **Track:** Track 2 · Developer Tools & Infrastructure (`$3,000 USD`)
- **Repository (MIT):** https://github.com/talkingape/yumaguard-bittensor-mcp
- **Live Project URL:** https://talkingape.github.io/yumaguard-bittensor-mcp/
- **Demo & Pitch Video:** https://youtu.be/vPeQBQ0O_as (MP4 release backup: https://github.com/talkingape/yumaguard-bittensor-mcp/releases/tag/v0.1.0)
- **Builder:** Gang Wang (`uncaughtape@gmail.com` · GitHub `talkingape` · Telegram `@talkingape`)
- **Payout Wallet (EVM):** `0x13523bEBaf8d054beB8470911F5A6d5275E7E60a`
- **Prior-work disclosure:** Built from scratch during the 2026 Bittensor Global Hackathon with zero runtime dependencies. No live subnet has been deployed.

## Alternative Track 1 route

Choose only one project. To switch, implement authenticated miner and validator transport, bind assignments to rounds, benchmark solver quality, obtain test TAO, deploy a live subnet and supply its Testnet NetUID. No subnet has been deployed.
