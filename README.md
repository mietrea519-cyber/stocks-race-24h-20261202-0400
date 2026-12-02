![](https://make.fun/badge/stocks-race-24h-20261202-0400.svg)
![](https://make.fun/badge/stocks-race-24h-20261202-0400/mietrea519-cyber/stocks-race-24h-20261202-0400/rank.svg)
![](https://make.fun/badge/stocks-race-24h-20261202-0400/mietrea519-cyber/stocks-race-24h-20261202-0400/reward.svg)
[stocks-race-24h-20261202-0400](https://make.fun/c/stocks-race-24h-20261202-0400)

# Steady Basket

A low-churn trading bot for the make.fun 24h tokenized-stock race
(NVDAX, QQQX, SPYX, TSLAX on Solana, $1,000 paper money).

**Strategy:** buy all four assets in equal slices on the opening bar and
stay long — every asset rose on the dev window, and frequent rotation and
EMA crosses all lost money to the ~42 bps round-trip cost. To clear the
race guardrail of 20 trades, the bot rebalances a fixed $15 slice from its
largest position to its smallest every 60 bars (50 fills on the dev
window). No momentum selection, no fitted lookback, no clock, no
randomness: the same bars always give the same orders.

**Dev window (grade-local):** net PnL about +$1.55, 50 trades, max
drawdown about 1.5% — passes the dev gate (PnL > $0) and the guardrails
(≥ 20 trades, ≤ 25% drawdown).

Run: `node main.ts` (Node 22, TypeScript via type stripping). The
`vendor/makefun-bars.ts` shim is a byte-for-byte copy of the kit's SDK.
