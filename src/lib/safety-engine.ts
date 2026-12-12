import { CoinGeckoTokenBundle } from "./coingecko";
import {
  CheckStatus,
  SafetyCheckItem,
  SolanaSecurityData,
  TokenSafetyReport,
  VerdictLevel,
} from "./types";

export function formatUsdCompact(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "N/A";
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
  if (value >= 1) return `$${value.toFixed(2)}`;
  return `$${value.toFixed(4)}`;
}

export function formatAge(days: number | null): string {
  if (days === null || !Number.isFinite(days)) return "Unknown";
  if (days < 1) {
    const hours = Math.max(1, Math.round(days * 24));
    return `${hours} hour${hours === 1 ? "" : "s"}`;
  }
  if (days < 30) {
    const d = Math.round(days);
    return `${d} day${d === 1 ? "" : "s"}`;
  }
  if (days < 365) {
    const months = Math.round(days / 30);
    return `${months} month${months === 1 ? "" : "s"}`;
  }
  const years = (days / 365).toFixed(1);
  return `${years} years`;
}

export function buildTokenSafetyReport(
  cg: CoinGeckoTokenBundle,
  sol: SolanaSecurityData
): TokenSafetyReport {
  let score = 100;
  const checks: SafetyCheckItem[] = [];
  const riskNotes: string[] = [];
  const safeNotes: string[] = [];

  // 1. Contract Control (Solana Mint & Freeze Authority)
  if (!sol.rpcVerified) {
    checks.push({
      id: "authorities",
      question: "Can someone print more tokens or freeze your wallet?",
      status: "info",
      headline: "Data not available yet",
      explanation:
        "Solana mint authority data is not available yet. Refresh in a moment before swapping.",
      metricLabel: "Solana Mint",
      metricValue: "Data not available yet",
      source: "Solana Onchain RPC",
    });
    score -= 10;
  } else if (sol.isMintRevoked && sol.isFreezeRevoked) {
    checks.push({
      id: "authorities",
      question: "Can someone print more tokens or freeze your wallet?",
      status: "pass",
      headline: "No — supply is fixed and wallets cannot be frozen",
      explanation:
        "Both Mint Authority and Freeze Authority are permanently disabled on Solana. Nobody can print surprise tokens or lock your balance.",
      metricLabel: "Mint / Freeze",
      metricValue: "Both Revoked",
      source: "Solana Onchain RPC",
    });
    safeNotes.push("nobody can print new tokens or freeze your wallet");
  } else if (!sol.isMintRevoked && !sol.isFreezeRevoked) {
    // Stablecoins/regulated tokens sometimes have both; penalize heavily unless established CoinGecko asset
    const isMajor = Boolean(cg.coingeckoCoinId && (cg.marketCapUsd ?? 0) > 50_000_000);
    score -= isMajor ? 15 : 40;
    checks.push({
      id: "authorities",
      question: "Can someone print more tokens or freeze your wallet?",
      status: isMajor ? "warn" : "fail",
      headline: isMajor
        ? "Managed token — issuer can mint or freeze"
        : "Yes — the creator still controls minting and freezing",
      explanation: isMajor
        ? "This is a large managed asset where the issuer retains mint and freeze controls (common for regulated stablecoins or bridged tokens)."
        : "The token creator can still print unlimited new tokens or freeze your wallet so you cannot sell. Be very careful.",
      metricLabel: "Mint / Freeze",
      metricValue: "Both Active",
      source: "Solana Onchain RPC",
    });
    riskNotes.push("the creator can still mint new tokens or freeze wallets");
  } else if (!sol.isMintRevoked) {
    score -= 22;
    checks.push({
      id: "authorities",
      question: "Can someone print more tokens or freeze your wallet?",
      status: "warn",
      headline: "More tokens can still be minted",
      explanation:
        "Freeze authority is disabled (good), but the creator still holds Mint Authority and could increase the supply.",
      metricLabel: "Mint Authority",
      metricValue: "Still Active",
      source: "Solana Onchain RPC",
    });
    riskNotes.push("new tokens can still be minted");
  } else {
    score -= 28;
    checks.push({
      id: "authorities",
      question: "Can someone print more tokens or freeze your wallet?",
      status: "fail",
      headline: "Wallets can be frozen by the creator",
      explanation:
        "Supply is fixed, but Freeze Authority is still active — the creator could block specific wallets from selling.",
      metricLabel: "Freeze Authority",
      metricValue: "Still Active",
      source: "Solana Onchain RPC",
    });
    riskNotes.push("wallets can be frozen by the creator");
  }

  // 2. Liquidity & Exit (CoinGecko Total Reserve & Top Pool)
  const liq = cg.totalLiquidityUsd;
  let liqStatus: CheckStatus = "pass";
  let liqHeadline = "";
  let liqExplanation = "";

  if (liq >= 500_000) {
    liqStatus = "pass";
    liqHeadline = `Yes — deep liquidity (${formatUsdCompact(liq)})`;
    liqExplanation = `There is plenty of money in ${cg.topPool?.dex ?? "Solana DEX"} pools to buy or sell easily without moving the price.`;
    safeNotes.push(`deep liquidity (${formatUsdCompact(liq)})`);
  } else if (liq >= 50_000) {
    liqStatus = "warn";
    score -= 14;
    liqHeadline = `Moderate liquidity (${formatUsdCompact(liq)})`;
    liqExplanation =
      "Small swaps should go through fine, but larger orders may get a worse price (slippage). Stick to small amounts.";
    riskNotes.push(`moderate liquidity (${formatUsdCompact(liq)})`);
  } else {
    liqStatus = "fail";
    score -= 35;
    liqHeadline = `Very thin liquidity (${formatUsdCompact(liq)})`;
    liqExplanation =
      "There is very little money backing this token on DEXs. Even a small trade can swing the price wildly, or leave you stuck.";
    riskNotes.push(`very thin liquidity (${formatUsdCompact(liq)})`);
  }

  checks.push({
    id: "liquidity",
    question: "Can you easily sell it back?",
    status: liqStatus,
    headline: liqHeadline,
    explanation: liqExplanation,
    metricLabel: "Pool Liquidity",
    metricValue: formatUsdCompact(liq),
    source: "CoinGecko Onchain API",
  });

  // 3. Track Record / Pool Age + CoinGecko Verified Listing
  const ageDays = cg.topPool?.ageDays ?? null;
  const isListedOnCG = Boolean(cg.coingeckoCoinId);
  let ageStatus: CheckStatus = "pass";
  let ageHeadline = "";
  let ageExplanation = "";

  if ((ageDays !== null && ageDays >= 90) || (isListedOnCG && (ageDays === null || ageDays >= 30))) {
    ageStatus = "pass";
    ageHeadline = isListedOnCG
      ? `Established & listed on CoinGecko (${formatAge(ageDays)})`
      : `Trading for ${formatAge(ageDays)}`;
    ageExplanation = isListedOnCG
      ? "This token has a verified CoinGecko listing and an established trading pool on Solana."
      : "The main trading pool has been live for several months, which lowers the chance of an instant rug pull.";
    safeNotes.push(
      isListedOnCG ? "verified on CoinGecko" : `trading for ${formatAge(ageDays)}`
    );
  } else if (ageDays !== null && ageDays >= 7) {
    ageStatus = "warn";
    score -= 12;
    ageHeadline = `Relatively new (${formatAge(ageDays)} old)`;
    ageExplanation =
      "This pool launched recently. Newer tokens are much more volatile and carry higher risk than established projects.";
    riskNotes.push(`the pool is only ${formatAge(ageDays)} old`);
  } else if (ageDays !== null) {
    ageStatus = "fail";
    score -= 25;
    ageHeadline = `Brand new pool (${formatAge(ageDays)} old)`;
    ageExplanation =
      "This pool was created less than a week ago. Most scam tokens and pump-and-dumps happen in the first few days.";
    riskNotes.push(`the pool is brand new (${formatAge(ageDays)} old)`);
  } else {
    ageStatus = isListedOnCG ? "pass" : "info";
    ageHeadline = isListedOnCG ? "Listed on CoinGecko" : "Pool age unavailable";
    ageExplanation = isListedOnCG
      ? "Recognized in the CoinGecko main catalog."
      : "Could not determine the exact creation time of the top pool.";
  }

  checks.push({
    id: "age",
    question: "How long has it been around?",
    status: ageStatus,
    headline: ageHeadline,
    explanation: ageExplanation,
    metricLabel: "Top Pool Age",
    metricValue: formatAge(ageDays),
    source: "CoinGecko Onchain API",
  });

  // 4. Recent Sell Pressure (CoinGecko Pool Trades + 24h Txns)
  const sellPct = cg.tradeActivity?.sellPressurePct ?? null;
  const buys24 = cg.topPool?.buys24h ?? 0;
  const sells24 = cg.topPool?.sells24h ?? 0;
  const totalTx24 = buys24 + sells24;

  let pressureStatus: CheckStatus = "pass";
  let pressureHeadline = "Balanced buying and selling";
  let pressureExplanation = "Recent trades show healthy two-way activity without panic dumping.";
  let pressureMetric = "Balanced";

  if (sellPct !== null) {
    const roundedSell = Math.round(sellPct);
    pressureMetric = `${100 - roundedSell}% Buy / ${roundedSell}% Sell`;
    if (sellPct >= 75) {
      pressureStatus = "fail";
      score -= 18;
      pressureHeadline = `Heavy selling right now (${roundedSell}% sell volume)`;
      pressureExplanation =
        "Most of the latest trades on the main DEX pool are people cashing out. Buying into a sharp dump can be risky.";
      riskNotes.push(`${roundedSell}% of recent trade volume is selling`);
    } else if (sellPct >= 62) {
      pressureStatus = "warn";
      score -= 8;
      pressureHeadline = `More sellers than buyers (${roundedSell}% sells)`;
      pressureExplanation =
        "Selling pressure is elevated in recent trades. Watch the price trend before jumping in.";
    } else {
      pressureStatus = "pass";
      pressureHeadline = `Healthy trading activity (${100 - roundedSell}% buys)`;
      pressureExplanation = `Across the latest ${cg.tradeActivity?.sampleSize ?? 20} DEX swaps, buying and selling are well balanced.`;
    }
  } else if (totalTx24 > 0) {
    const sellRatio24 = Math.round((sells24 / totalTx24) * 100);
    pressureMetric = `${buys24} buys / ${sells24} sells (24h)`;
    if (sellRatio24 >= 75) {
      pressureStatus = "warn";
      score -= 10;
      pressureHeadline = `Elevated 24h selling (${sellRatio24}% sells)`;
      pressureExplanation = "More wallets sold than bought over the last 24 hours.";
    }
  } else {
    pressureStatus = "warn";
    score -= 10;
    pressureHeadline = "Very low recent trading";
    pressureExplanation = "Almost no recent swaps were recorded on the main DEX pool.";
    pressureMetric = "Low activity";
  }

  checks.push({
    id: "pressure",
    question: "Are people buying or dumping right now?",
    status: pressureStatus,
    headline: pressureHeadline,
    explanation: pressureExplanation,
    metricLabel: "Recent Trades",
    metricValue: pressureMetric,
    source: "CoinGecko Onchain API",
  });

  // 5. Whale Concentration (Solana Onchain Top 10 Holders + CoinGecko Holder Distribution)
  const top10Pct = cg.cgTop10HolderPct ?? sol.top10HolderPct;
  let whaleStatus: CheckStatus = "info";
  let whaleHeadline = "Data not available yet";
  let whaleExplanation =
    "Holder distribution data is not available yet for this token. Check Solscan before making a large trade.";
  let whaleMetric = "Data not available yet";

  if (top10Pct !== null) {
    whaleMetric = `${top10Pct.toFixed(1)}% in Top 10`;
    // Note: Exchange/treasury wallets can hold large shares on major tokens
    const isMajorToken = Boolean(cg.coingeckoCoinId && (cg.marketCapUsd ?? 0) > 100_000_000);
    if (top10Pct <= 30) {
      whaleStatus = "pass";
      whaleHeadline = `Well distributed (${top10Pct.toFixed(1)}% in top 10 wallets)`;
      whaleExplanation =
        "Ownership is spread across many holders, so no single small group can easily crash the price.";
    } else if (top10Pct <= 60 || isMajorToken) {
      whaleStatus = isMajorToken ? "pass" : "warn";
      if (!isMajorToken) {
        score -= 12;
        riskNotes.push(`top 10 wallets hold ${top10Pct.toFixed(0)}% of supply`);
      }
      whaleHeadline = isMajorToken
        ? `Large exchange/treasury vaults (${top10Pct.toFixed(1)}% in top 10)`
        : `Moderately concentrated (${top10Pct.toFixed(1)}% in top 10)`;
      whaleExplanation = isMajorToken
        ? "Top accounts on major tokens typically belong to exchanges, staking vaults, or protocol treasuries."
        : "A relatively small set of wallets holds a big chunk of supply. If one whale sells, the price could dip fast.";
    } else {
      whaleStatus = "fail";
      score -= 22;
      whaleHeadline = `Heavily concentrated (${top10Pct.toFixed(1)}% in top 10 wallets)`;
      whaleExplanation =
        "Over 60% of all tokens sit in just 10 wallets. If insiders decide to sell, regular buyers could lose most of their value.";
      riskNotes.push(`top 10 wallets control ${top10Pct.toFixed(0)}% of supply`);
    }
  }

  checks.push({
    id: "whales",
    question: "Do a few whales control everything?",
    status: whaleStatus,
    headline: whaleHeadline,
    explanation: whaleExplanation,
    metricLabel: "Top 10 Share",
    metricValue: whaleMetric,
    source: cg.cgTop10HolderPct !== null ? "CoinGecko Onchain API" : "CoinGecko + Solana RPC",
  });

  // Clamp score & derive verdict
  score = Math.max(0, Math.min(100, Math.round(score)));

  let verdict: VerdictLevel = "safe";
  let headline = "Looks Safe to Swap";
  if (score < 45 || checks.filter((c) => c.status === "fail").length >= 2) {
    verdict = "danger";
    headline = "High Risk — Think Twice";
  } else if (score < 75 || checks.some((c) => c.status === "fail")) {
    verdict = "caution";
    headline = "Proceed with Caution";
  }

  // Build plain-English 2-sentence summary
  let plainEnglishSummary = "";
  if (verdict === "safe") {
    const positives = safeNotes.slice(0, 3).join(", ");
    plainEnglishSummary = `${cg.name} (${cg.symbol}) passes our core safety checks${positives ? ` — ${positives}` : ""}. It looks straightforward for everyday Solana users to buy or sell.`;
  } else if (verdict === "caution") {
    const mainRisk = riskNotes[0] || "some elevated volatility metrics";
    plainEnglishSummary = `${cg.name} (${cg.symbol}) has a few yellow flags: ${mainRisk}. Only swap an amount you are comfortable risking and review the checks below first.`;
  } else {
    const topRisks = riskNotes.slice(0, 2).join(" and ") || "multiple high-risk signals";
    plainEnglishSummary = `Be careful with ${cg.name} (${cg.symbol}): ${topRisks}. Beginners should avoid swapping this token unless they fully understand the risks.`;
  }

  const coingeckoUrl = cg.coingeckoCoinId
    ? `https://www.coingecko.com/en/coins/${cg.coingeckoCoinId}?utm_source=klear&utm_medium=referral`
    : `https://www.geckoterminal.com/solana/tokens/${cg.address}?utm_source=klear&utm_medium=referral`;

  return {
    address: cg.address,
    name: cg.name,
    symbol: cg.symbol,
    decimals: sol.decimals ?? cg.decimals,
    imageUrl: cg.imageUrl,
    coingeckoCoinId: cg.coingeckoCoinId,
    coingeckoUrl,
    priceUsd: cg.priceUsd,
    priceChange24h: cg.priceChange24h,
    marketCapUsd: cg.marketCapUsd,
    fdvUsd: cg.fdvUsd,
    volume24hUsd: cg.volume24hUsd,
    totalLiquidityUsd: cg.totalLiquidityUsd,
    gtScore: cg.gtScore,
    holderCount: cg.holderCount,
    websites: cg.websites,
    twitterHandle: cg.twitterHandle,
    telegramHandle: cg.telegramHandle,
    score,
    verdict,
    headline,
    plainEnglishSummary,
    checks,
    topPool: cg.topPool,
    tradeActivity: cg.tradeActivity,
    solanaSecurity: sol,
    ohlcv24h: cg.ohlcv24h,
    roundTrip: null,
    apiTier: cg.tier,
    checkedAt: new Date().toISOString(),
  };
}
