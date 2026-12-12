import { NextRequest, NextResponse } from "next/server";
import { searchSolanaTokens } from "@/lib/coingecko";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams.get("q")?.trim() || "";
  if (!query) {
    return NextResponse.json({ results: [] });
  }

  try {
    const results = await searchSolanaTokens(query);
    return NextResponse.json({ results });
  } catch (err) {
    console.error("Error in /api/search:", err);
    return NextResponse.json({ results: [] }, { status: 500 });
  }
}
