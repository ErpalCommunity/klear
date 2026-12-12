import { NextRequest, NextResponse } from "next/server";
import { LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { getSolanaConnection, isValidSolanaAddress } from "@/lib/solana";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ address: string }> }
) {
  const { address } = await context.params;
  const clean = address.trim();

  if (!isValidSolanaAddress(clean)) {
    return NextResponse.json({ error: "Invalid Solana address" }, { status: 400 });
  }

  try {
    const connection = getSolanaConnection();
    const lamports = await connection.getBalance(new PublicKey(clean));
    return NextResponse.json(
      {
        address: clean,
        lamports,
        sol: lamports / LAMPORTS_PER_SOL,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (err) {
    console.error("Error in /api/balance/[address]:", err);
    return NextResponse.json({ error: "Failed to fetch SOL balance" }, { status: 502 });
  }
}
