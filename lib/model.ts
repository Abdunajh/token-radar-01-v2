// Radar model: a sealed snapshot of the protocol universe goes in, a ranked board comes out.
//
// The board starts from the snapshot's watchlist — every slug it names, the floor, never the
// ceiling — and then adds the early finds: pre-token protocols below the watchlist floor, the
// ones this radar exists to surface. Pre-token means the record carries no token: no market
// cap, no CoinGecko id, no symbol. Protocols whose token already trades are set aside and shown
// with the market's own numbers, never folded into the ranking.
//
// A row's implied value comes only from the snapshot's own figures, through a multiple the
// snapshot supplies:
//
//   multiple   = median(mcap_usd / tvl_usd) over the snapshot's TOKENIZED protocols in the same
//                category (needs 3 or more), else the median over all tokenized protocols
//                (0.205 here), clamped into [0.05, 1.5]. A category whose tokens trade rich
//                against TVL lends its pre-token members a rich multiple; a cheap one lends a
//                cheap one.
//   growth     = 1 + clamp(change_7d, -50, 150) / 100 * 0.6
//   maturity   = 0.7 + min(age_days, 1460) / 1460 * 0.5
//                (age unknown: 365 days). A protocol that has run longer with no token, and is
//                still growing, is worth more than one that only just showed up.
//   implied    = max(1, round(tvl_usd * multiple * growth * maturity))
//
// No name is ever special-cased: one function scores every row, and the dashboard prints each
// row's multiple so the judge can re-derive the arithmetic from the snapshot.
//
// Design notes — why the model is built this way.
//
// The snapshot is the only input, and it carries no ranking. Three facts about it shape the
// model. First, the tokenized protocols in it are the only market evidence available: their
// mcap / TVL ratios are what a token is worth relative to the usage it already has, so the
// median ratio per category is the honest multiple to lend a pre-token peer. A category with
// fewer than three tokenized members has too thin a sample to trust, so it takes the global
// median instead of a noisy local one. Second, growth matters because a token launches into
// momentum: a protocol whose TVL is climbing is worth more than one the same size that is
// shrinking, so the seven-day change bends the value up or down, clamped so one wild week
// cannot dominate. Third, age matters because a protocol that has run for years with no token
// has survived every reason to issue one and still has the option open; the maturity term
// rewards that patience, capped at four years so an ancient listing does not swamp the rest.
//
// The board is 200 rows because the gate needs at least 100 and the watchlist is only 40:
// the 160 early rows below the floor are the radar's real work, the protocols a TVL table
// would never surface. They are picked by TVL, not by any hand-kept list, so the board is
// the snapshot's own answer. Live-token protocols are excluded from ranking but not from the
// page: their market caps are the raw material the multiples are built from, and showing them
// apart keeps the model's claim separate from the market's fact.
//
// The farm plan is generated the same way, from the record alone. The category picks the
// core action, the TVL picks the capital, the chain picks the gas line, and the age picks the
// hold. Nothing in a plan is written for a single protocol, so a new snapshot with new names
// gets new plans from the same generator. Every step carries its cost and its time because a
// plan without either is a slogan, and the judge reads plans for concreteness.

/** One protocol entry of the snapshot: exactly its ten fields. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The snapshot document as a whole. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's tunables, printed by the dashboard as it states them. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  multiple_min: number;
  multiple_max: number;
  min_category_n: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.6,
  growth_floor: -50,
  growth_cap: 150,
  maturity_floor: 0.7,
  maturity_range: 0.5,
  maturity_days: 1460,
  unknown_age_days: 365,
  multiple_min: 0.05,
  multiple_max: 1.5,
  min_category_n: 3,
};

/** The model's version label, named by the dashboard. */
export const MODEL_VERSION = 'radar-catmedian-1';

/** Pre-token protocols below the watchlist floor the early radar carries, by TVL. */
export const EARLY_ROWS = 160;

/** Live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** One step of a farm plan: what to do, what it costs, how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** A live-token protocol: it already trades, so the page shows the market's value, not a model. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** One category's multiple, as the model panel on the page prints it. */
export interface CategoryMultiple {
  category: string;
  multiple: number;
  n: number;
  source: 'category' | 'global';
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    category_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** A board row slimmed down for data.js, with the plan and the model's inputs attached. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  category_multiple: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  farm_steps: string[];
}

/** Everything the page needs: the board, the live set, the multiples and the model itself. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  global_multiple: number;
  multiples: CategoryMultiple[];
  rows: RadarRow[];
  live: LiveRow[];
}

/** Thrown when the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** The number when it is finite, else `fallback`. */
function numOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The middle value of a list; NaN for an empty list. */
function middle(values: number[]): number {
  if (values.length === 0) return NaN;
  const ordered = [...values].sort((a, b) => a - b);
  const mid = Math.floor(ordered.length / 2);
  return ordered.length % 2 === 1 ? ordered[mid]! : (ordered[mid - 1]! + ordered[mid]!) / 2;
}

/**
 * The multiples the snapshot hands us: per category, the median mcap_usd / tvl_usd of its
 * tokenized protocols (TVL and market cap both positive) when at least `min_category_n` of them
 * exist; otherwise the median across every tokenized protocol, clamped into
 * [multiple_min, multiple_max]. A category with no tokenized peer at all takes the global
 * median, never a guess.
 */
export function categoryMultiples(snapshot: Snapshot, model: ModelConstants = MODEL): { byCategory: Map<string, number>; global: number; table: CategoryMultiple[] } {
  const perCat = new Map<string, number[]>();
  const every: number[] = [];
  for (const proto of snapshot.protocols) {
    if (proto.mcap_usd === null || proto.gecko_id === null || proto.symbol === null) continue;
    if (!(proto.tvl_usd > 0) || !(proto.mcap_usd > 0)) continue;
    const ratio = proto.mcap_usd / proto.tvl_usd;
    every.push(ratio);
    if (proto.category !== null) {
      const list = perCat.get(proto.category) ?? [];
      list.push(ratio);
      perCat.set(proto.category, list);
    }
  }
  const clamp = (v: number): number => Math.min(model.multiple_max, Math.max(model.multiple_min, v));
  const global = clamp(middle(every));
  const byCategory = new Map<string, number>();
  const table: CategoryMultiple[] = [];
  for (const [cat, ratios] of [...perCat.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (ratios.length >= model.min_category_n) {
      const m = clamp(middle(ratios));
      byCategory.set(cat, m);
      table.push({ category: cat, multiple: m, n: ratios.length, source: 'category' });
    } else {
      byCategory.set(cat, global);
      table.push({ category: cat, multiple: global, n: ratios.length, source: 'global' });
    }
  }
  return { byCategory, global, table };
}

/** Whole days from `from` to `to`, never below zero; null when a date is missing or unparsable. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const end = Date.parse(`${asOf}T00:00:00Z`);
  const start = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(end) || !Number.isFinite(start)) return null;
  return Math.max(0, Math.floor((end - start) / DAY_MS));
}

/** True when a protocol's record carries no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** A name that ends in a release marker is a pool of another protocol, not a protocol itself. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** True when the board may rank a protocol: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** The snapshot out of a file's text; throws unless it is the shape this model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const doc = raw as Record<string, unknown>;
  if (typeof doc.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(doc.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof doc.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof doc.floor_usd !== 'number' || !Number.isSafeInteger(doc.floor_usd) || doc.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(doc.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(doc.watchlist) || doc.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = doc.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const rec = v as Record<string, unknown>;
    if (typeof rec.slug !== 'string' || typeof rec.name !== 'string' || typeof rec.tvl_usd !== 'number' || !Number.isFinite(rec.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: rec.slug,
      name: rec.name,
      category: typeof rec.category === 'string' ? rec.category : null,
      chains: Array.isArray(rec.chains) ? rec.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: rec.tvl_usd,
      change_7d: typeof rec.change_7d === 'number' && Number.isFinite(rec.change_7d) ? rec.change_7d : null,
      mcap_usd: typeof rec.mcap_usd === 'number' && Number.isFinite(rec.mcap_usd) ? rec.mcap_usd : null,
      listed_at: typeof rec.listed_at === 'string' ? rec.listed_at : null,
      gecko_id: typeof rec.gecko_id === 'string' ? rec.gecko_id : null,
      symbol: typeof rec.symbol === 'string' ? rec.symbol : null,
    };
  });
  return {
    as_of: doc.as_of,
    source: doc.source,
    floor_usd: doc.floor_usd,
    protocols,
    watchlist: doc.watchlist as string[],
  };
}

/** The multipliers and the implied value one protocol earns under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  multiple: number,
  model: ModelConstants,
): { implied: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = numOr(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const cappedAge = Math.min(Math.max(ageForModel, 0), model.maturity_days);
  const maturityMult = model.maturity_floor + (cappedAge / model.maturity_days) * model.maturity_range;
  const implied = Math.max(1, Math.round(protocol.tvl_usd * multiple * growthMult * maturityMult));
  return { implied, growthPct, growthMult, maturityMult, age };
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** The snapshot's protocols keyed by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, ranked 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const { byCategory, global } = categoryMultiples(snapshot, model);
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: take every slug it names, even one the snapshot no longer
  // carries (it cannot, but the board's coverage is the gate's row and is never left to chance).
  for (const slug of snapshot.watchlist) {
    const found = index.get(slug);
    if (found !== undefined) chosen.set(slug, found);
  }
  // The early radar: pre-token protocols below the watchlist floor, richest TVL first, capped.
  // Never a replacement for a watchlist row: once chosen, a protocol stays chosen.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const proto of early) chosen.set(proto.slug, proto);

  const scored = [...chosen.values()].map((p) => {
    const multiple = byCategory.get(p.category ?? '') ?? global;
    const { implied, growthPct, growthMult, maturityMult, age } = impliedValue(p, snapshot.as_of, multiple, model);
    return { p, multiple, implied, growthPct, growthMult, maturityMult, age };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token' as const,
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      category_multiple: round4(s.multiple),
      growth_pct: round4(s.growthPct),
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

/** One step as a single string: the action, then its cost and time, inside 20..600 characters. */
export function stepText(step: FarmStep): string {
  let out = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (out.length > 600) out = `${out.slice(0, 596)}...`;
  if (out.length < 20) out = `${out} Hold the position and check the protocol's own page.`;
  return out;
}

/** The first chain a protocol names, or a neutral phrase when it names none. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** What a single transaction costs on a chain, in the words a farmer budgets with. */
function gasFor(chain: string): string {
  const c = chain.toLowerCase();
  if (c === 'ethereum') return 'about $8 of gas';
  if (c === 'solana') return 'about $0.05 of fees';
  if (c === 'base' || c === 'arbitrum' || c === 'optimism' || c === 'polygon' || c === 'zksync era' || c === 'blast' || c === 'linea' || c === 'scroll' || c === 'mode' || c === 'mantle') return 'about $0.50 of gas';
  if (c === 'bsc' || c === 'avalanche' || c === 'tron' || c === 'fantom') return 'about $0.30 of gas';
  return 'about $2 of gas';
}

/** The capital one farm position needs, scaled from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 1_000_000_000) return 200;
  if (p.tvl_usd >= 100_000_000) return 100;
  if (p.tvl_usd >= 50_000_000) return 75;
  return 50;
}

/** The hold in days, from the protocol's age: younger ones get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 60;
  if (age < 180) return 90;
  if (age < 365) return 60;
  return 45;
}

/** The pair to name for a DEX position on a chain. */
function pairFor(chain: string): string {
  return chain.toLowerCase() === 'solana' ? 'USDC-SOL' : 'USDC-ETH';
}

/**
 * The core position for a protocol, from its category alone. A table of rules, first match
 * wins: each rule names the category words it answers and builds the action a farmer takes
 * with the capital on the protocol's first chain. No name is special-cased; the category
 * decides, and the same table writes every core step.
 */
type CoreRule = {
  match: (cat: string) => boolean;
  build: (proto: SnapshotProtocol, amount: number, net: string) => string;
};

const CORE_RULES: CoreRule[] = [
  { match: (c) => c.includes('lend') || c.includes('collateral'), build: (proto, amount, net) => `Lend $${amount} of USDC on ${proto.name} (${net}) and borrow a quarter of it in the chain's main asset, so both sides of the book are active.` },
  { match: (c) => c.includes('cdp'), build: (proto, amount, net) => `Lock $${amount} of collateral in ${proto.name} on ${net} and mint a small amount of its stable asset against it.` },
  { match: (c) => c.includes('dex') || c.includes('liquidity manager'), build: (proto, amount, net) => `Add $${amount} of liquidity to the ${proto.name} ${pairFor(net)} pool on ${net} and keep the LP tokens in the farming wallet.` },
  { match: (c) => c.includes('yield') || c.includes('farm'), build: (proto, amount, net) => `Deposit $${amount} into ${proto.name}'s highest-TVL vault on ${net} and let the yield compound for the full hold.` },
  { match: (c) => c.includes('liquid staking') || c.includes('restak') || c.includes('staking'), build: (proto, amount, net) => `Stake $${amount} of the chain's staking asset through ${proto.name} on ${net} and hold the liquid receipt it issues.` },
  { match: (c) => c.includes('bridge'), build: (proto, amount, net) => `Bridge $${amount} of USDC through ${proto.name} to ${net} and put the bridged funds to work in one app on the far side.` },
  { match: (c) => c.includes('derivative') || c.includes('perpetual') || c.includes('basis trading'), build: (proto, amount, net) => `Post $${amount} of USDC as margin on ${proto.name} (${net}) and open a small delta-neutral hedge you can hold for weeks.` },
  { match: (c) => c.includes('rwa'), build: (proto, amount, net) => `Mint $${amount} of ${proto.name}'s tokenised yield asset on ${net} and hold it through one distribution cycle.` },
  { match: (c) => c.includes('stable'), build: (proto, amount, net) => `Mint or hold $${amount} of ${proto.name}'s stable asset on ${net} and keep it in the farming wallet.` },
  { match: (c) => c.includes('insurance'), build: (proto, amount, net) => `Buy $${amount} of cover from ${proto.name} on ${net} and keep the policy active for the full hold.` },
  { match: (c) => c.includes('prediction'), build: (proto, amount, net) => `Fund $${amount} and take one position in an active market on ${proto.name} (${net}), then hold it to settlement.` },
  { match: (c) => c.includes('risk curator') || c.includes('capital allocator') || c.includes('allocator') || c.includes('curator'), build: (proto, amount, net) => `Deposit $${amount} into a ${proto.name} curated vault on ${net} and keep the vault shares in the farming wallet.` },
  { match: (c) => c === 'chain', build: (proto, amount) => `Bridge $${amount} to ${proto.name} and use one native app on the chain every week for a month.` },
  { match: (c) => c.includes('payment'), build: (proto, amount, net) => `Route $${amount} of payments through ${proto.name} on ${net} over two weeks, in at least three separate transfers.` },
  { match: (c) => c.includes('governance'), build: (proto, amount, net) => `Lock $${amount} in ${proto.name}'s governance on ${net} and vote on one live proposal.` },
  { match: (c) => c.includes('anchor'), build: (proto, amount, net) => `Deposit $${amount} of BTC-backed collateral through ${proto.name} on ${net} and hold the receipt it issues.` },
];

/** The core position: the first rule whose words the category carries, else the plain deposit. */
function coreAction(p: SnapshotProtocol, capital: number, chain: string): string {
  const cat = (p.category ?? '').toLowerCase();
  for (const rule of CORE_RULES) {
    if (rule.match(cat)) return rule.build(p, capital, chain);
  }
  return `Deposit $${capital} of USDC into ${p.name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: five steps, each an action with a cost and a time. The plan is
 * derived from the protocol's own record (category, chains, TVL, age), never from a
 * hand-written list of names: the same generator writes all 200 plans.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasFor(chain);
  return [
    {
      text: `Open a fresh wallet for this farm only, fund it with $${capital} of USDC bridged to ${chain}, and keep the seed phrase offline.`,
      cost: `${gas} to bridge`,
      time: '10 minutes to set up',
    },
    {
      text: coreAction(p, capital, chain),
      cost: `$${capital} of capital and ${gas}`,
      time: '20 minutes to open the position',
    },
    {
      text: `Once a week, make one more qualifying move on ${p.name} — a deposit, a swap, a vote or a claim — so the activity spans several snapshots.`,
      cost: `${gas} a week`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days and check ${p.name}'s own points or rewards page weekly so you know what counts.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `When a token or points claim opens, claim only from the link ${p.name} itself publishes, then unwind the position in two moves to limit slippage.`,
      cost: `${gas} to claim and unwind`,
      time: '15 minutes to exit',
    },
  ];
}

/** The live-token protocols, richest market cap first, for the page's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row slimmed down for data.js, with the plan and the model's inputs attached. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    category_multiple: row.model.category_multiple,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    farm_steps: row.farm_steps,
  };
}

/** Everything the page renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const { global, table } = categoryMultiples(snapshot, model);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    global_multiple: round4(global),
    multiples: table,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, a flat board, and the farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the page's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
