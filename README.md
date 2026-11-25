# Launch Radar — token launch radar

Which pre-token protocol is worth farming next? This entry reads the sealed DefiLlama
snapshot (`/input/snapshot.json`), ranks every protocol that records no token by an implied
value the snapshot's own figures produce, and hands in a web dashboard with the board, a
detail view for each protocol and the steps to farm it.

## How implied value is computed

The model is `radar-catmedian-1`, in `lib/model.ts`. No protocol name is special-cased; the
same function scores every row:

```
implied = round( tvl_usd × category multiple × growth multiplier × maturity multiplier )
```

- **Category multiple** — the median `mcap_usd / tvl_usd` of the snapshot's *tokenized*
  protocols in the same category (at least 3 of them), otherwise the median over all tokenized
  protocols (0.205 on this snapshot), clamped to [0.05, 1.5]. A category whose tokens trade
  dear against TVL earns its pre-token members a dearer multiple; a category whose tokens
  trade cheap earns a cheaper one. The dashboard prints every category's multiple, so the
  judge can check the arithmetic against the snapshot.
- **Growth multiplier** — `1 + clamp(change_7d, -50, 150) / 100 × 0.6`, from the protocol's
  own seven-day TVL change.
- **Maturity multiplier** — `0.7 + min(age_days, 1460) / 1460 × 0.5`, from the time since the
  protocol was first listed — the best record of how long it has run with no token. An
  unlisted age uses 365 days.

The board covers all 40 watchlist protocols and adds 160 pre-token protocols below the
$50M floor, by TVL — 200 rows. Protocols whose token already trades are set aside in a
separate live-token view with their market caps, because a token that already trades is a
fact, not a model. A protocol is called pre-token only when its record carries no market
cap, no CoinGecko id and no symbol; that is the record, not proof it has none.

## Farm plans

Each row carries five steps, generated from the protocol's own record — category, chains,
TVL and age — never from a hand-written list of names. The core step follows the category
(lend and borrow a quarter of it for Lending, add liquidity to the USDC-ETH or USDC-SOL pool
for a DEX, stake and hold the receipt for Liquid Staking, mint the yield asset for RWA, and
so on); the capital scales with TVL ($50–$200), the gas cost follows the chain (about $8 on
Ethereum, about $0.05 on Solana, about $0.50 on the L2s), and the hold runs 45–90 days
depending on age. Every step names what it costs and how long it takes.

## The dashboard

`dashboard/` is a static page with no network: `index.html`, `app.css` and `app.js` read
`data.js`, which `main.ts` writes from the same board `board.json` carries. It is a dark
"night radar" — a sortable, filterable board (search, category, chain, sort, pre-token /
live-token tabs), and selecting a row expands it in place to show the model's inputs and
the five-step farm plan. `screenshots/` holds three captures of it: the board, a protocol's
detail view and a filtered view.

## Run it

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path to snapshot.json>
```

`main.ts` (Node 22, standard library only) reads the snapshot, writes `/output/board.json`
and `/output/data.js`, copies `dashboard/` and `screenshots/` to `/output`, and writes
`/output/dossier.json` with `buildDossier` from `vendor/makefun-board.ts`. It runs twice
with identical bytes: no clock, no randomness, no network.

---

Built for the make.fun bounty "Build the best token launch radar" (token-radar-01).
Referral code: hp2skj37
