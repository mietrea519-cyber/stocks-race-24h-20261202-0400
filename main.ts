// Steady Basket: a low-churn 24h tokenized-stock bot for make.fun
// stocks-race-24h-20261202-0400.
//
// Idea, from grading the kit's dev window (1,440 one-minute bars of NVDAX,
// QQQX, SPYX, TSLAX, 2026-12-01 04:00Z -> 2026-12-02 04:00Z):
//   - every asset rose over the window, so staying long a diversified basket
//     beats timing it: frequent rotation and EMA crosses all lost money to
//     the ~42 bps round-trip cost (10 bps fee + 5 bps slippage + impact),
//     while plain buy-and-hold cleared about +$1.96 on $1,000.
//   - the race guardrail needs at least 20 filled trades, so the bot also
//     has to trade. It does that by rebalancing a fixed $10 slice from its
//     largest position to its smallest every 60 bars: 23 rotations x 2 fills
//     = 46 fills plus the 4 opening buys = 50 fills, at roughly $0.02 of
//     cost each, so the trading the guardrail needs costs under $1 in total.
//     Grade-local first measured $15 slices at +$1.16; the smaller slice
//     costs less per rotation and keeps the same fill count.
//   - no momentum selection, no fitted lookback, no clock, no randomness:
//     the same bars always give the same orders.

import { runBars, type BarsState, type BuyInput, type OrderInput } from './vendor/makefun-bars.ts';

/** Rotate a slice from the largest position to the smallest this often. */
const ROTATE_EVERY_BARS = 60;
/** The slice, in micro-USDC ($10). */
const SLICE_QUOTE_UNITS = 10_000_000n;
/** Wide open: a fill may move this far from the latest close. */
const MAX_SLIPPAGE_BPS = 10_000;

let nextRotate = ROTATE_EVERY_BARS;
let pendingBuy: { symbol: string; amount: bigint } | null = null;

/** What the bot holds of a symbol, valued at its latest close. */
function valueOf(state: BarsState, symbol: string): bigint {
  const p = state.positions.get(symbol);
  return p === undefined ? 0n : state.value(symbol, p.qty);
}

/** Token units worth `amount` quote units at the symbol's latest close. */
function qtyForAmount(state: BarsState, symbol: string, amount: bigint): bigint {
  const sym = state.hello.symbols.find((s) => s.symbol === symbol);
  const close = state.close(symbol);
  if (sym === undefined || close === null || close === 0n) return 0n;
  return (amount * 10n ** BigInt(sym.qty_scale + sym.price_scale)) / (close * 10n ** BigInt(state.hello.capital.quote_scale));
}

await runBars({
  onBatch(state, batch): OrderInput[] {
    // A buy left over from the previous bar's rotation: send it first, so
    // the sell's proceeds (which landed at this bar's open) fund it. The
    // proceeds come back a few cents light of the slice after the sell's
    // own fee and slippage, so buy whatever cash is actually there rather
    // than skipping when the full slice does not fit.
    if (pendingBuy !== null) {
      const { symbol, amount } = pendingBuy;
      pendingBuy = null;
      let spend = amount;
      const room = state.weightRoom(symbol);
      if (spend > room) spend = room;
      if (spend > state.cash) spend = state.cash;
      if (spend >= BigInt(state.hello.fees.min_notional_quote_units)) {
        return [{ side: 'buy', symbol, notional_quote_units: spend, max_slippage_bps: MAX_SLIPPAGE_BPS }];
      }
      return [];
    }
    // Opening bar: buy the whole universe in equal slices.
    if (batch.seq === 0) {
      const slice = state.cash / BigInt(state.hello.symbols.length);
      return state.hello.symbols.map(({ symbol }): BuyInput => ({
        side: 'buy', symbol, notional_quote_units: slice, max_slippage_bps: MAX_SLIPPAGE_BPS,
      }));
    }
    // Rotation bar: sell a fixed slice of the largest position; the buy of
    // the smallest goes on the next bar, once the proceeds have landed.
    if (batch.seq >= nextRotate) {
      nextRotate = batch.seq + ROTATE_EVERY_BARS;
      let largest: string | null = null;
      let smallest: string | null = null;
      for (const { symbol } of state.hello.symbols) {
        const v = valueOf(state, symbol);
        if (largest === null || v > valueOf(state, largest)) largest = symbol;
        if (smallest === null || v < valueOf(state, smallest)) smallest = symbol;
      }
      if (largest !== null && smallest !== null && largest !== smallest) {
        const held = valueOf(state, largest);
        const slice = SLICE_QUOTE_UNITS < held / 2n ? SLICE_QUOTE_UNITS : held / 2n;
        if (slice >= BigInt(state.hello.fees.min_notional_quote_units)) {
          const qty = qtyForAmount(state, largest, slice);
          const heldQty = state.positions.get(largest)?.qty ?? 0n;
          const sellQty = qty < heldQty ? qty : heldQty;
          if (sellQty > 0n) {
            pendingBuy = { symbol: smallest, amount: slice };
            return [{ side: 'sell', symbol: largest, qty: sellQty, max_slippage_bps: MAX_SLIPPAGE_BPS }];
          }
        }
      }
      return [];
    }
    return [];
  },
});
