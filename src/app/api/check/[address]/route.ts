import { NextRequest, NextResponse } from "next/server";
import { fetchCoinGeckoTokenBundle, fetchSolFiatRates } from "@/lib/coingecko";
import { simulateRoundTripExit } from "@/lib/jupiter";
import { buildTokenSafetyReport } from "@/lib/safety-engine";
import { fetchSolanaOnchainSecurity, isValidSolanaAddress } from "@/lib/solana";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ address: string }> }
) {
  const { address } = await context.params;
  const cleanAddress = address.trim();

  if (!isValidSolanaAddress(cleanAddress)) {
    return NextResponse.json(
      {
        error:
          "That doesn't look like a valid Solana token address. Paste a Solana mint address or search by token name.",
      },
      { status: 400 }
    );
  }

  try {
    const [cgResult, solResult, ratesResult] = await Promise.allSettled([
      fetchCoinGeckoTokenBundle(cleanAddress),
      fetchSolanaOnchainSecurity(cleanAddress),
      fetchSolFiatRates(),
    ]);

    const cgBundle = cgResult.status === "fulfilled" ? cgResult.value : null;
    const solSecurity =
      solResult.status === "fulfilled"
        ? solResult.value
        : {
            isValidMint: false,
            mintAuthority: null,
            freezeAuthority: null,
            isMintRevoked: false,
            isFreezeRevoked: false,
            isToken2022: false,
            decimals: null,
            top10HolderPct: null,
            top1HolderPct: null,
            rpcVerified: false,
          };

    if (!cgBundle) {
      return NextResponse.json(
        {
          error:
            "No active Solana trading pools found for this token on CoinGecko yet. Double-check the address or try another token.",
        },
        { status: 404 }
      );
    }

    const solUsd = ratesResult.status === "fulfilled" ? ratesResult.value.solUsd : 100;
    const roundTripResult = await Promise.allSettled([
      simulateRoundTripExit(cleanAddress, solUsd),
    ]);
    const roundTrip =
      roundTripResult[0].status === "fulfilled" ? roundTripResult[0].value : null;

    const report = buildTokenSafetyReport(cgBundle, solSecurity);
    report.roundTrip = roundTrip;

    // If round-trip exit is completely blocked (potential honeypot), downgrade verdict!
    if (roundTrip && !roundTrip.canSell) {
      report.score = Math.min(report.score, 25);
      report.verdict = "danger";
      report.headline = "High Risk — Exit Blocked";
      report.plainEnglishSummary = `Warning: Jupiter could not find a live sell route back to SOL for ${report.name} (${report.symbol}). Do not buy unless you are certain you can exit.`;
    }

    return NextResponse.json(report, {
      headers: {
        "Cache-Control": "public, s-maxage=20, stale-while-revalidate=40",
      },
    });
  } catch (err) {
    console.error("Error in /api/check/[address]:", err);
    return NextResponse.json(
      { error: "Unable to complete safety check right now. Please try again." },
      { status: 500 }
    );
  }
}
