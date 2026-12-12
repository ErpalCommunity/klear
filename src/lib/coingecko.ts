import { FiatRates, OhlcvPoint, PoolSummary, SearchResultToken, TradeActivitySummary } from "./types";

type ApiTier = "analyst_pro" | "demo" | "public_geckoterminal";

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();

function getCached<T>(key: string): T | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached<T>(key: string, data: T, ttlMs: number) {
  if (memoryCache.size > 500) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

export function getCoinGeckoConfig(): {
  tier: ApiTier;
  baseUrl: string;
  headers: Record<string, string>;
} {
  const proKey = process.env.COINGECKO_API_KEY?.trim();
  const demoKey = process.env.COINGECKO_DEMO_API_KEY?.trim();

  if (proKey) {
    return {
      tier: "analyst_pro",
      baseUrl: "https://pro-api.coingecko.com/api/v3/onchain",
      headers: {
        accept: "application/json",
        "x-cg-pro-api-key": proKey,
      },
    };
  }

  if (demoKey) {
    return {
      tier: "demo",
      baseUrl: "https://api.coingecko.com/api/v3/onchain",
      headers: {
        accept: "application/json",
        "x-cg-demo-api-key": demoKey,
      },
    };
  }

  return {
    tier: "public_geckoterminal",
    baseUrl: "https://api.geckoterminal.com/api/v2",
    headers: {
      accept: "application/json;version=20230302",
    },
  };
}

async function fetchOnchainJson<T>(
  path: string,
  ttlMs = 30_000
): Promise<{ data: T | null; tier: ApiTier }> {
  const config = getCoinGeckoConfig();
  const cacheKey = `${config.tier}:${path}`;
  const cached = getCached<T>(cacheKey);
  if (cached) {
    return { data: cached, tier: config.tier };
  }

  const url = `${config.baseUrl}${path}`;
  try {
    const res = await fetch(url, {
      headers: config.headers,
      next: { revalidate: Math.floor(ttlMs / 1000) },
      signal: AbortSignal.timeout(10_000),
    });

    if (res.ok) {
      const json = (await res.json()) as T;
      setCached(cacheKey, json, ttlMs);
      return { data: json, tier: config.tier };
    }

    // If a paid/demo key hits an error, gracefully try public GeckoTerminal
    if (config.tier !== "public_geckoterminal" && (res.status === 401 || res.status === 429)) {
      const fallbackRes = await fetch(`https://api.geckoterminal.com/api/v2${path}`, {
        headers: { accept: "application/json;version=20230302" },
        signal: AbortSignal.timeout(10_000),
      });
      if (fallbackRes.ok) {
        const json = (await fallbackRes.json()) as T;
        setCached(`public_geckoterminal:${path}`, json, ttlMs);
        return { data: json, tier: "public_geckoterminal" };
      }
    }

    return { data: null, tier: config.tier };
  } catch {
    return { data: null, tier: config.tier };
  }
}

function toNum(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export interface CoinGeckoTokenBundle {
  tier: ApiTier;
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  imageUrl: string | null;
  coingeckoCoinId: string | null;
  priceUsd: number | null;
  priceChange24h: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  volume24hUsd: number | null;
  totalLiquidityUsd: number;
  gtScore: number | null;
  holderCount: number | null;
  cgTop10HolderPct: number | null;
  websites: string[];
  twitterHandle: string | null;
  telegramHandle: string | null;
  topPool: PoolSummary | null;
  tradeActivity: TradeActivitySummary | null;
  ohlcv24h: OhlcvPoint[];
}

export async function fetchCoinGeckoTokenBundle(
  address: string
): Promise<CoinGeckoTokenBundle | null> {
  const [tokenSettled, infoSettled] = await Promise.allSettled([
    fetchOnchainJson<Record<string, unknown>>(
      `/networks/solana/tokens/${encodeURIComponent(address)}?include=top_pools`,
      30_000
    ),
    fetchOnchainJson<Record<string, unknown>>(
      `/networks/solana/tokens/${encodeURIComponent(address)}/info`,
      60_000
    ),
  ]);

  const tokenRes =
    tokenSettled.status === "fulfilled"
      ? tokenSettled.value
      : { data: null, tier: getCoinGeckoConfig().tier };
  const infoRes =
    infoSettled.status === "fulfilled"
      ? infoSettled.value
      : { data: null, tier: getCoinGeckoConfig().tier };

  const tokenData = (tokenRes.data?.data ?? null) as Record<string, unknown> | null;
  if (!tokenData) return null;

  const attrs = (tokenData.attributes ?? {}) as Record<string, unknown>;
  const included = (tokenRes.data?.included ?? []) as Array<Record<string, unknown>>;
  const infoAttrs = ((infoRes.data?.data as Record<string, unknown> | undefined)?.attributes ??
    {}) as Record<string, unknown>;

  // Extract top pool from included pools
  let topPool: PoolSummary | null = null;
  const pools = included.filter((item) => item.type === "pool");
  if (pools.length > 0) {
    // Pick highest liquidity pool
    const sorted = [...pools].sort((a, b) => {
      const aLiq = toNum((a.attributes as Record<string, unknown>)?.reserve_in_usd) ?? 0;
      const bLiq = toNum((b.attributes as Record<string, unknown>)?.reserve_in_usd) ?? 0;
      return bLiq - aLiq;
    });
    const best = sorted[0];
    const pAttrs = (best.attributes ?? {}) as Record<string, unknown>;
    const pRels = (best.relationships ?? {}) as Record<string, Record<string, Record<string, string>>>;
    const txns = (pAttrs.transactions as Record<string, Record<string, number>> | undefined)?.h24;
    const priceChanges = pAttrs.price_change_percentage as Record<string, string> | undefined;
    const volumes = pAttrs.volume_usd as Record<string, string> | undefined;
    const createdAt = (pAttrs.pool_created_at as string) || null;
    const ageDays = createdAt
      ? Math.max(0, (Date.now() - new Date(createdAt).getTime()) / (1000 * 60 * 60 * 24))
      : null;

    topPool = {
      address: (pAttrs.address as string) || String(best.id ?? "").replace(/^solana_/, ""),
      name: (pAttrs.name as string) || "Solana DEX Pool",
      dex: formatDexName(pRels?.dex?.data?.id || "Solana DEX"),
      liquidityUsd: toNum(pAttrs.reserve_in_usd) ?? 0,
      volume24hUsd: toNum(volumes?.h24) ?? 0,
      priceChange24h: toNum(priceChanges?.h24),
      createdAt,
      ageDays,
      buys24h: Number(txns?.buys ?? 0),
      sells24h: Number(txns?.sells ?? 0),
    };
  }

  // Fetch recent trades + 24h hourly OHLCV for the top pool in parallel
  let tradeActivity: TradeActivitySummary | null = null;
  let ohlcv24h: OhlcvPoint[] = [];

  if (topPool?.address) {
    const [tradesSettled, ohlcvSettled] = await Promise.allSettled([
      fetchOnchainJson<Record<string, unknown>>(
        `/networks/solana/pools/${encodeURIComponent(topPool.address)}/trades`,
        20_000
      ),
      fetchOnchainJson<Record<string, unknown>>(
        `/networks/solana/pools/${encodeURIComponent(topPool.address)}/ohlcv/hour?aggregate=1&limit=24`,
        60_000
      ),
    ]);

    const tradesRes =
      tradesSettled.status === "fulfilled" ? tradesSettled.value : { data: null };
    const ohlcvRes =
      ohlcvSettled.status === "fulfilled" ? ohlcvSettled.value : { data: null };

    const tradesList = (tradesRes.data?.data ?? []) as Array<Record<string, unknown>>;
    if (tradesList.length > 0) {
      let buyCount = 0;
      let sellCount = 0;
      let buyVolumeUsd = 0;
      let sellVolumeUsd = 0;
      for (const t of tradesList) {
        const ta = (t.attributes ?? {}) as Record<string, unknown>;
        const kind = String(ta.kind ?? "").toLowerCase();
        const vol = toNum(ta.volume_in_usd) ?? 0;
        if (kind === "sell") {
          sellCount += 1;
          sellVolumeUsd += vol;
        } else {
          buyCount += 1;
          buyVolumeUsd += vol;
        }
      }
      const totalVol = buyVolumeUsd + sellVolumeUsd;
      const sellPressurePct =
        totalVol > 0
          ? (sellVolumeUsd / totalVol) * 100
          : (sellCount / Math.max(1, buyCount + sellCount)) * 100;

      tradeActivity = {
        sampleSize: tradesList.length,
        buyCount,
        sellCount,
        buyVolumeUsd,
        sellVolumeUsd,
        sellPressurePct,
      };
    }

    const ohlcvList = (
      (ohlcvRes.data?.data as Record<string, unknown> | undefined)?.attributes as
        | Record<string, unknown>
        | undefined
    )?.ohlcv_list as Array<number[]> | undefined;

    if (Array.isArray(ohlcvList) && ohlcvList.length > 0) {
      ohlcv24h = ohlcvList
        .map((row) => ({
          timestamp: Number(row[0]),
          close: Number(row[4]),
        }))
        .filter((p) => Number.isFinite(p.timestamp) && Number.isFinite(p.close))
        .sort((a, b) => a.timestamp - b.timestamp);
    }
  }

  // Extract optional holder info from CoinGecko /info (available on Analyst/Pro or populated tokens)
  const holdersObj = infoAttrs.holders as Record<string, unknown> | undefined;
  const holderCount = toNum(holdersObj?.count);
  const distPct = holdersObj?.distribution_percentage as Record<string, string> | undefined;
  const cgTop10HolderPct = toNum(distPct?.top_10);

  const volumes = attrs.volume_usd as Record<string, string> | undefined;
  const totalReserve = toNum(attrs.total_reserve_in_usd) ?? topPool?.liquidityUsd ?? 0;

  return {
    tier: tokenRes.tier,
    address: (attrs.address as string) || address,
    name: (attrs.name as string) || (infoAttrs.name as string) || "Unknown Token",
    symbol: (attrs.symbol as string) || (infoAttrs.symbol as string) || "TOKEN",
    decimals: Number(attrs.decimals ?? infoAttrs.decimals ?? 6),
    imageUrl: (attrs.image_url as string) || (infoAttrs.image_url as string) || null,
    coingeckoCoinId:
      (attrs.coingecko_coin_id as string) || (infoAttrs.coingecko_coin_id as string) || null,
    priceUsd: toNum(attrs.price_usd),
    priceChange24h: topPool?.priceChange24h ?? null,
    marketCapUsd: toNum(attrs.market_cap_usd),
    fdvUsd: toNum(attrs.fdv_usd),
    volume24hUsd: toNum(volumes?.h24) ?? topPool?.volume24hUsd ?? null,
    totalLiquidityUsd: Math.max(totalReserve, topPool?.liquidityUsd ?? 0),
    gtScore: toNum(infoAttrs.gt_score),
    holderCount,
    cgTop10HolderPct,
    websites: Array.isArray(infoAttrs.websites)
      ? (infoAttrs.websites as string[]).filter(Boolean)
      : [],
    twitterHandle: (infoAttrs.twitter_handle as string) || null,
    telegramHandle: (infoAttrs.telegram_handle as string) || null,
    topPool,
    tradeActivity,
    ohlcv24h,
  };
}

export async function searchSolanaTokens(query: string): Promise<SearchResultToken[]> {
  const clean = query.trim();
  if (!clean) return [];

  const res = await fetchOnchainJson<Record<string, unknown>>(
    `/search/pools?query=${encodeURIComponent(clean)}&network=solana&include=base_token`,
    30_000
  );

  const pools = (res.data?.data ?? []) as Array<Record<string, unknown>>;
  const included = (res.data?.included ?? []) as Array<Record<string, unknown>>;
  const tokenMap = new Map<string, Record<string, unknown>>();
  for (const inc of included) {
    if (inc.type === "token" && typeof inc.id === "string") {
      tokenMap.set(inc.id, (inc.attributes ?? {}) as Record<string, unknown>);
    }
  }

  const seen = new Set<string>();
  const results: SearchResultToken[] = [];

  for (const pool of pools) {
    const attrs = (pool.attributes ?? {}) as Record<string, unknown>;
    const rels = (pool.relationships ?? {}) as Record<string, Record<string, Record<string, string>>>;
    const baseTokenId = rels?.base_token?.data?.id;
    if (!baseTokenId) continue;

    const address = baseTokenId.replace(/^solana_/, "");
    // Skip wrapped SOL as search result unless explicitly searched
    if (seen.has(address)) continue;
    seen.add(address);

    const tokenAttrs = tokenMap.get(baseTokenId);
    const poolName = String(attrs.name ?? "");
    const fallbackSymbol = poolName.split("/")[0]?.trim() || "TOKEN";
    const priceChanges = attrs.price_change_percentage as Record<string, string> | undefined;
    const volumes = attrs.volume_usd as Record<string, string> | undefined;

    results.push({
      address,
      name: (tokenAttrs?.name as string) || fallbackSymbol,
      symbol: (tokenAttrs?.symbol as string) || fallbackSymbol,
      imageUrl: (tokenAttrs?.image_url as string) || null,
      priceUsd: toNum(attrs.base_token_price_usd),
      priceChange24h: toNum(priceChanges?.h24),
      liquidityUsd: toNum(attrs.reserve_in_usd) ?? 0,
      volume24hUsd: toNum(volumes?.h24) ?? 0,
      dex: formatDexName(rels?.dex?.data?.id || "Solana DEX"),
    });
  }

  // Always rank highest-liquidity canonical Solana tokens first for consumer safety
  results.sort((a, b) => b.liquidityUsd - a.liquidityUsd);
  return results.slice(0, 8);
}

export async function fetchTrendingSolanaTokens(): Promise<SearchResultToken[]> {
  const res = await fetchOnchainJson<Record<string, unknown>>(
    `/networks/solana/trending_pools?include=base_token`,
    60_000
  );

  const pools = (res.data?.data ?? []) as Array<Record<string, unknown>>;
  const included = (res.data?.included ?? []) as Array<Record<string, unknown>>;
  const tokenMap = new Map<string, Record<string, unknown>>();
  for (const inc of included) {
    if (inc.type === "token" && typeof inc.id === "string") {
      tokenMap.set(inc.id, (inc.attributes ?? {}) as Record<string, unknown>);
    }
  }

  const seen = new Set<string>();
  const results: SearchResultToken[] = [];

  for (const pool of pools) {
    const attrs = (pool.attributes ?? {}) as Record<string, unknown>;
    const rels = (pool.relationships ?? {}) as Record<string, Record<string, Record<string, string>>>;
    const baseTokenId = rels?.base_token?.data?.id;
    if (!baseTokenId) continue;

    const address = baseTokenId.replace(/^solana_/, "");
    // Skip WSOL and USDC in trending showcase
    if (
      seen.has(address) ||
      address === "So11111111111111111111111111111111111111112" ||
      address === "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
    ) {
      continue;
    }
    seen.add(address);

    const tokenAttrs = tokenMap.get(baseTokenId);
    const poolName = String(attrs.name ?? "");
    const fallbackSymbol = poolName.split("/")[0]?.trim() || "TOKEN";
    const priceChanges = attrs.price_change_percentage as Record<string, string> | undefined;
    const volumes = attrs.volume_usd as Record<string, string> | undefined;

    results.push({
      address,
      name: (tokenAttrs?.name as string) || fallbackSymbol,
      symbol: (tokenAttrs?.symbol as string) || fallbackSymbol,
      imageUrl: (tokenAttrs?.image_url as string) || null,
      priceUsd: toNum(attrs.base_token_price_usd),
      priceChange24h: toNum(priceChanges?.h24),
      liquidityUsd: toNum(attrs.reserve_in_usd) ?? 0,
      volume24hUsd: toNum(volumes?.h24) ?? 0,
      dex: formatDexName(rels?.dex?.data?.id || "Solana DEX"),
    });

    if (results.length >= 6) break;
  }

  return results;
}

function formatDexName(dexId: string): string {
  const map: Record<string, string> = {
    raydium: "Raydium",
    "raydium-clmm": "Raydium CLMM",
    orca: "Orca",
    "orca-whirlpool": "Orca Whirlpool",
    meteora: "Meteora",
    "meteora-dlmm": "Meteora DLMM",
    pumpswap: "PumpSwap",
    pumpfun: "Pump.fun",
    jupiter: "Jupiter",
  };
  const key = dexId.toLowerCase();
  if (map[key]) return map[key];
  return dexId
    .split(/[-_]/g)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
    .join(" ");
}

export async function fetchSolFiatRates(): Promise<FiatRates> {
  const cacheKey = "cg:sol_fiat_rates";
  const cached = getCached<FiatRates>(cacheKey);
  if (cached) return cached;

  const proKey = process.env.COINGECKO_API_KEY?.trim();
  const demoKey = process.env.COINGECKO_DEMO_API_KEY?.trim();

  const url = proKey
    ? "https://pro-api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd,eur,gbp"
    : "https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd,eur,gbp";

  const headers: Record<string, string> = { accept: "application/json" };
  if (proKey) headers["x-cg-pro-api-key"] = proKey;
  else if (demoKey) headers["x-cg-demo-api-key"] = demoKey;

  try {
    const res = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        solana?: { usd?: number; eur?: number; gbp?: number };
      };
      const solUsd = Number(json.solana?.usd ?? 0);
      const solEur = Number(json.solana?.eur ?? 0);
      const solGbp = Number(json.solana?.gbp ?? 0);
      if (solUsd > 0) {
        const rates: FiatRates = {
          solUsd,
          solEur: solEur > 0 ? solEur : solUsd * 0.92,
          solGbp: solGbp > 0 ? solGbp : solUsd * 0.78,
          eurPerUsd: solEur > 0 ? solEur / solUsd : 0.92,
          gbpPerUsd: solGbp > 0 ? solGbp / solUsd : 0.78,
          updatedAt: new Date().toISOString(),
        };
        setCached(cacheKey, rates, 60_000);
        return rates;
      }
    }
  } catch {
    // fall through to safe fallback
  }

  return {
    solUsd: 100,
    solEur: 92,
    solGbp: 78,
    eurPerUsd: 0.92,
    gbpPerUsd: 0.78,
    updatedAt: new Date().toISOString(),
  };
}

export interface MultiTokenMeta {
  address: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  priceUsd: number | null;
  liquidityUsd: number;
  volume24hUsd: number;
  coingeckoCoinId: string | null;
}

export async function fetchMultiSolanaTokens(
  addresses: string[]
): Promise<Map<string, MultiTokenMeta>> {
  const result = new Map<string, MultiTokenMeta>();
  const unique = Array.from(new Set(addresses.filter(Boolean))).slice(0, 60);
  if (unique.length === 0) return result;

  // CoinGecko /tokens/multi supports up to 30 addresses per request
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += 30) {
    chunks.push(unique.slice(i, i + 30));
  }

  const settled = await Promise.allSettled(
    chunks.map((chunk) =>
      fetchOnchainJson<Record<string, unknown>>(
        `/networks/solana/tokens/multi/${chunk.map(encodeURIComponent).join(",")}`,
        45_000
      )
    )
  );

  for (const res of settled) {
    if (res.status !== "fulfilled" || !res.value.data) continue;
    const list = (res.value.data.data ?? []) as Array<Record<string, unknown>>;
    for (const item of list) {
      const attrs = (item.attributes ?? {}) as Record<string, unknown>;
      const addr = String(attrs.address || "").trim();
      if (!addr) continue;
      const volumes = attrs.volume_usd as Record<string, string> | undefined;
      result.set(addr, {
        address: addr,
        name: (attrs.name as string) || "Unknown Token",
        symbol: (attrs.symbol as string) || "TOKEN",
        imageUrl: (attrs.image_url as string) || null,
        priceUsd: toNum(attrs.price_usd),
        liquidityUsd: toNum(attrs.total_reserve_in_usd) ?? 0,
        volume24hUsd: toNum(volumes?.h24) ?? 0,
        coingeckoCoinId: (attrs.coingecko_coin_id as string) || null,
      });
    }
  }

  return result;
}
