import { RoundTripSimulation } from "./types";

const SOL_MINT = "So11111111111111111111111111111111111111112";

interface JupiterQuoteRaw {
  outAmount?: string;
  priceImpactPct?: string;
  routePlan?: Array<{ swapInfo?: { label?: string } }>;
}

async function fetchJupiterQuote(
  inputMint: string,
  outputMint: string,
  amountAtomic: string,
  slippageBps = 100
): Promise<JupiterQuoteRaw | null> {
  const params = new URLSearchParams({
    inputMint,
    outputMint,
    amount: amountAtomic,
    slippageBps: String(slippageBps),
  });

  const urls = [
    `https://lite-api.jup.ag/swap/v1/quote?${params.toString()}`,
    `https://quote-api.jup.ag/v6/quote?${params.toString()}`,
  ];

  for (const url of urls) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(6500) });
      if (!res.ok) continue;
      const data = (await res.json()) as JupiterQuoteRaw;
      if (data?.outAmount && Number(data.outAmount) > 0) {
        return data;
      }
    } catch {
      continue;
    }
  }
  return null;
}

function extractRouteLabel(quote: JupiterQuoteRaw): string {
  const labels = Array.from(
    new Set((quote.routePlan || []).map((r) => r.swapInfo?.label).filter(Boolean))
  );
  return labels.length > 0 ? labels.slice(0, 2).join(" → ") : "Jupiter";
}

/**
 * Simulates buying ~$100 of the token with SOL and immediately selling it back to SOL.
 * Verifies sellability (honeypot check) and computes plain-English round-trip exit loss.
 */
export async function simulateRoundTripExit(
  tokenMint: string,
  solUsd: number
): Promise<RoundTripSimulation | null> {
  if (!tokenMint || tokenMint === SOL_MINT) return null;

  const safeSolUsd = Number.isFinite(solUsd) && solUsd > 1 ? solUsd : 100;
  const testedUsd = 100;
  const testedSol = Math.max(0.05, Math.min(5, Number((testedUsd / safeSolUsd).toFixed(4))));
  const inLamports = Math.floor(testedSol * 1_000_000_000);

  const buyQuote = await fetchJupiterQuote(SOL_MINT, tokenMint, String(inLamports), 150);
  if (!buyQuote?.outAmount) {
    return {
      testedSol,
      testedUsd,
      estimatedReturnUsd: 0,
      lossPct: 100,
      canSell: false,
      buyRoute: "None",
      sellRoute: "None",
      verdict: "blocked",
      summary: "No liquid swap route found on Jupiter right now. You may not be able to trade this token.",
    };
  }

  const sellQuote = await fetchJupiterQuote(tokenMint, SOL_MINT, buyQuote.outAmount, 150);
  if (!sellQuote?.outAmount) {
    return {
      testedSol,
      testedUsd,
      estimatedReturnUsd: 0,
      lossPct: 100,
      canSell: false,
      buyRoute: extractRouteLabel(buyQuote),
      sellRoute: "Blocked",
      verdict: "blocked",
      summary:
        "You can buy this token, but Jupiter found no sell route back to SOL. High risk of getting stuck.",
    };
  }

  const returnedLamports = Number(sellQuote.outAmount);
  const ratio = Math.min(1, Math.max(0, returnedLamports / inLamports));
  const lossPct = Math.max(0, (1 - ratio) * 100);
  const estimatedReturnUsd = Number((testedUsd * ratio).toFixed(2));

  let verdict: "clean" | "slippage" | "blocked" = "clean";
  let summary = "";

  if (lossPct <= 2.0) {
    verdict = "clean";
    summary = `Sellable right now. A $100 buy & instant sell returns ~$${estimatedReturnUsd.toFixed(2)} (${lossPct.toFixed(2)}% spread).`;
  } else if (lossPct <= 10.0) {
    verdict = "slippage";
    summary = `Sellable, with noticeable spread. A $100 buy & instant sell returns ~$${estimatedReturnUsd.toFixed(2)} (-${lossPct.toFixed(1)}%).`;
  } else {
    verdict = "blocked";
    summary = `Heavy exit cost: a $100 buy & instant sell would only return ~$${estimatedReturnUsd.toFixed(2)} (-${lossPct.toFixed(1)}%).`;
  }

  return {
    testedSol,
    testedUsd,
    estimatedReturnUsd,
    lossPct,
    canSell: true,
    buyRoute: extractRouteLabel(buyQuote),
    sellRoute: extractRouteLabel(sellQuote),
    verdict,
    summary,
  };
}
