import { NextRequest, NextResponse } from "next/server";
import { fetchCoinGeckoTokenBundle } from "@/lib/coingecko";
import { buildTokenSafetyReport, formatUsdCompact } from "@/lib/safety-engine";
import { fetchSolanaOnchainSecurity, isValidSolanaAddress } from "@/lib/solana";

export const dynamic = "force-dynamic";

const SOL_MINT = "So11111111111111111111111111111111111111112";
const DEFAULT_TOKEN = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";

const ACTION_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids",
  "X-Action-Version": "2.1.3",
  "X-Blockchain-Ids": "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: ACTION_HEADERS });
}

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token")?.trim() || DEFAULT_TOKEN;

  if (!isValidSolanaAddress(token)) {
    return NextResponse.json(
      { message: "Invalid Solana token mint address." },
      { status: 400, headers: ACTION_HEADERS }
    );
  }

  try {
    const [cgSettled, solSettled] = await Promise.allSettled([
      fetchCoinGeckoTokenBundle(token),
      fetchSolanaOnchainSecurity(token),
    ]);

    const cg = cgSettled.status === "fulfilled" ? cgSettled.value : null;
    const sol =
      solSettled.status === "fulfilled"
        ? solSettled.value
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

    if (!cg) {
      return NextResponse.json(
        { message: "Token not found on CoinGecko Solana DEX pools." },
        { status: 404, headers: ACTION_HEADERS }
      );
    }

    const report = buildTokenSafetyReport(cg, sol);
    const badge =
      report.verdict === "safe" ? "🟢" : report.verdict === "caution" ? "🟡" : "🔴";

    const origin = req.nextUrl.origin;
    const baseHref = `${origin}/api/actions/check?token=${encodeURIComponent(token)}`;
    const icon =
      report.imageUrl ||
      "https://coin-images.coingecko.com/coins/images/4128/large/solana.png";

    const payload = {
      type: "action",
      icon,
      title: `${badge} ${report.symbol} — ${report.headline} (${report.score}/100)`,
      description: `${report.plainEnglishSummary} Liquidity: ${formatUsdCompact(report.totalLiquidityUsd)}. Mint revoked: ${report.solanaSecurity.isMintRevoked ? "Yes" : "No"}. Freeze revoked: ${report.solanaSecurity.isFreezeRevoked ? "Yes" : "No"}. Data provided by CoinGecko.`,
      label: `Swap for ${report.symbol}`,
      links: {
        actions: [
          {
            type: "transaction",
            label: `Swap 0.1 SOL → ${report.symbol}`,
            href: `${baseHref}&amount=0.1`,
          },
          {
            type: "transaction",
            label: `Swap 0.5 SOL → ${report.symbol}`,
            href: `${baseHref}&amount=0.5`,
          },
          {
            type: "transaction",
            label: `Custom SOL → ${report.symbol}`,
            href: `${baseHref}&amount={amount}`,
            parameters: [
              {
                name: "amount",
                label: "Amount in SOL (e.g. 0.25)",
                required: true,
              },
            ],
          },
        ],
      },
    };

    return NextResponse.json(payload, { headers: ACTION_HEADERS });
  } catch (err) {
    console.error("Solana Action GET error:", err);
    return NextResponse.json(
      { message: "Failed to run klear safety scan." },
      { status: 500, headers: ACTION_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token")?.trim() || DEFAULT_TOKEN;
  const amountStr = req.nextUrl.searchParams.get("amount")?.trim() || "0.1";
  const amountSol = Number(amountStr);

  if (!isValidSolanaAddress(token)) {
    return NextResponse.json(
      { message: "Invalid Solana token address." },
      { status: 400, headers: ACTION_HEADERS }
    );
  }

  if (!Number.isFinite(amountSol) || amountSol <= 0 || amountSol > 100) {
    return NextResponse.json(
      { message: "Please enter a valid SOL amount between 0.001 and 100." },
      { status: 400, headers: ACTION_HEADERS }
    );
  }

  try {
    const body = (await req.json()) as { account?: string };
    const account = body.account?.trim();
    if (!account || !isValidSolanaAddress(account)) {
      return NextResponse.json(
        { message: "Invalid or missing Solana wallet account." },
        { status: 400, headers: ACTION_HEADERS }
      );
    }

    const lamports = Math.floor(amountSol * 1_000_000_000);
    const quoteParams = new URLSearchParams({
      inputMint: SOL_MINT,
      outputMint: token,
      amount: String(lamports),
      slippageBps: "100",
    });

    const quoteRes = await fetch(
      `https://lite-api.jup.ag/swap/v1/quote?${quoteParams.toString()}`,
      { signal: AbortSignal.timeout(8000) }
    );

    if (!quoteRes.ok) {
      return NextResponse.json(
        { message: "No liquid Jupiter route found for this swap." },
        { status: 400, headers: ACTION_HEADERS }
      );
    }

    const quoteResponse = await quoteRes.json();

    const swapRes = await fetch("https://lite-api.jup.ag/swap/v1/swap", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        quoteResponse,
        userPublicKey: account,
        wrapAndUnwrapSol: true,
        dynamicComputeUnitLimit: true,
        prioritizationFeeLamports: "auto",
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!swapRes.ok) {
      return NextResponse.json(
        { message: "Failed to build swap transaction." },
        { status: 502, headers: ACTION_HEADERS }
      );
    }

    const swapData = (await swapRes.json()) as { swapTransaction?: string };
    if (!swapData.swapTransaction) {
      return NextResponse.json(
        { message: "Jupiter did not return a transaction." },
        { status: 502, headers: ACTION_HEADERS }
      );
    }

    return NextResponse.json(
      {
        transaction: swapData.swapTransaction,
        message: `Swapping ${amountSol} SOL via klear Safe Swap (Data provided by CoinGecko).`,
      },
      { headers: ACTION_HEADERS }
    );
  } catch (err) {
    console.error("Solana Action POST error:", err);
    return NextResponse.json(
      { message: "Unable to create Solana swap transaction." },
      { status: 500, headers: ACTION_HEADERS }
    );
  }
}
