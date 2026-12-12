import { NextResponse } from "next/server";
import { fetchTrendingSolanaTokens } from "@/lib/coingecko";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const tokens = await fetchTrendingSolanaTokens();
    return NextResponse.json(
      { tokens },
      {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
        },
      }
    );
  } catch (err) {
    console.error("Error in /api/trending:", err);
    return NextResponse.json({ tokens: [] }, { status: 500 });
  }
}
