import { NextRequest, NextResponse } from "next/server";
import { isValidSolanaAddress } from "@/lib/solana";

export const dynamic = "force-dynamic";

const SOL_MINT = "So11111111111111111111111111111111111111112";
const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

export async function GET(req: NextRequest) {
  const outputMint = req.nextUrl.searchParams.get("outputMint")?.trim() || "";
  const rawInputMint = req.nextUrl.searchParams.get("inputMint")?.trim();
  const amountStr = req.nextUrl.searchParams.get("amountSol")?.trim() || "0.1";
  const outputDecimals = Number(req.nextUrl.searchParams.get("decimals") || "6");
  const slippageBps = Number(req.nextUrl.searchParams.get("slippageBps") || "100");

  if (!isValidSolanaAddress(outputMint)) {
    return NextResponse.json({ error: "Invalid output token address" }, { status: 400 });
  }

  // If user is checking Wrapped SOL itself, quote USDC -> SOL automatically
  const isUsdcInput = rawInputMint === USDC_MINT || outputMint === SOL_MINT;
  const inputMint = isUsdcInput ? USDC_MINT : SOL_MINT;
  const inputDecimals = isUsdcInput ? 6 : 9;

  const amountNum = Number(amountStr);
  if (!Number.isFinite(amountNum) || amountNum <= 0 || amountNum > 1_000_000) {
    return NextResponse.json({ error: "Enter a valid amount" }, { status: 400 });
  }

  const atomicAmount = Math.floor(amountNum * Math.pow(10, inputDecimals));
  const queryParams = new URLSearchParams({
    inputMint,
    outputMint,
    amount: String(atomicAmount),
    slippageBps: String(Math.min(500, Math.max(50, slippageBps))),
  });

  const endpoints = [
    `https://lite-api.jup.ag/swap/v1/quote?${queryParams.toString()}`,
    `https://quote-api.jup.ag/v6/quote?${queryParams.toString()}`,
  ];

  for (const url of endpoints) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) continue;
      const quote = (await res.json()) as Record<string, unknown>;
      if (!quote.outAmount) continue;

      const outAmountNum = Number(quote.outAmount) / Math.pow(10, outputDecimals);
      const outAmountFormatted =
        outAmountNum >= 1000
          ? outAmountNum.toLocaleString("en-US", { maximumFractionDigits: 2 })
          : outAmountNum >= 1
            ? outAmountNum.toLocaleString("en-US", { maximumFractionDigits: 4 })
            : outAmountNum.toPrecision(4);

      const routePlan = (quote.routePlan as Array<{ swapInfo?: { label?: string } }>) || [];
      const labels = Array.from(
        new Set(routePlan.map((r) => r.swapInfo?.label).filter(Boolean))
      );

      return NextResponse.json({
        inputMint,
        outputMint,
        inAmount: String(atomicAmount),
        outAmount: String(quote.outAmount),
        outAmountFormatted,
        priceImpactPct: Number(quote.priceImpactPct ?? 0) * 100,
        routeLabel: labels.length > 0 ? labels.join(" → ") : "Jupiter Smart Route",
        rawQuote: quote,
      });
    } catch {
      continue;
    }
  }

  return NextResponse.json(
    { error: "Unable to fetch a live Jupiter swap quote for this token right now." },
    { status: 502 }
  );
}
