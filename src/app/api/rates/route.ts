import { NextResponse } from "next/server";
import { fetchSolFiatRates } from "@/lib/coingecko";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rates = await fetchSolFiatRates();
    return NextResponse.json(rates, {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
      },
    });
  } catch {
    return NextResponse.json(
      {
        solUsd: 100,
        solEur: 92,
        solGbp: 78,
        eurPerUsd: 0.92,
        gbpPerUsd: 0.78,
        updatedAt: new Date().toISOString(),
      },
      { status: 200 }
    );
  }
}
