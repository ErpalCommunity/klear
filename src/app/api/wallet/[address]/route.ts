import { NextRequest, NextResponse } from "next/server";
import { LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { fetchMultiSolanaTokens, fetchSolFiatRates } from "@/lib/coingecko";
import { getSolanaConnection, isValidSolanaAddress } from "@/lib/solana";
import {
  WalletDelegatedApproval,
  WalletScanReport,
  WalletSecurityAudit,
  WalletTokenHolding,
} from "@/lib/types";

export const dynamic = "force-dynamic";

const SPL_TOKEN_PROGRAM = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const RENT_PER_TOKEN_ACCOUNT_SOL = 0.00203928;

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ address: string }> }
) {
  const { address } = await context.params;
  const cleanAddress = address.trim();

  if (!isValidSolanaAddress(cleanAddress)) {
    return NextResponse.json(
      { error: "Enter a valid Solana wallet address." },
      { status: 400 }
    );
  }

  try {
    const walletPk = new PublicKey(cleanAddress);
    const connection = getSolanaConnection();

    const [balanceSettled, tokenAccountsSettled, ratesSettled, sigsSettled] =
      await Promise.allSettled([
        connection.getBalance(walletPk),
        connection.getParsedTokenAccountsByOwner(walletPk, {
          programId: SPL_TOKEN_PROGRAM,
        }),
        fetchSolFiatRates(),
        connection.getSignaturesForAddress(walletPk, { limit: 1 }),
      ]);

    const lamports = balanceSettled.status === "fulfilled" ? balanceSettled.value : 0;
    const solBalance = lamports / LAMPORTS_PER_SOL;
    const solUsd = ratesSettled.status === "fulfilled" ? ratesSettled.value.solUsd : 100;
    const solValueUsd = solBalance * solUsd;
    const hasOnchainActivity =
      sigsSettled.status === "fulfilled" ? sigsSettled.value.length > 0 : solBalance > 0;

    const rawAccounts =
      tokenAccountsSettled.status === "fulfilled" ? tokenAccountsSettled.value.value : [];

    // Inspect EVERY SPL token account for balances + real onchain security vulnerabilities
    const balanceByMint = new Map<string, number>();
    const rawDelegates: Array<{ mint: string; delegate: string; delegatedAmount: number }> = [];
    let frozenAccountsCount = 0;
    let emptyAccountsCount = 0;

    for (const acc of rawAccounts) {
      const info = (
        acc.account.data as {
          parsed?: {
            info?: {
              mint?: string;
              state?: string;
              delegate?: string;
              delegatedAmount?: { uiAmount?: number | null };
              tokenAmount?: { uiAmount?: number | null; decimals?: number };
            };
          };
        }
      )?.parsed?.info;
      if (!info?.mint) continue;

      const mint = info.mint;
      const uiAmount = info.tokenAmount?.uiAmount ?? 0;
      const decimals = info.tokenAmount?.decimals ?? 0;

      if (info.state === "frozen") {
        frozenAccountsCount += 1;
      }

      if (info.delegate && (info.delegatedAmount?.uiAmount ?? 0) > 0) {
        rawDelegates.push({
          mint,
          delegate: info.delegate,
          delegatedAmount: info.delegatedAmount?.uiAmount ?? 0,
        });
      }

      if (!uiAmount || uiAmount <= 0) {
        emptyAccountsCount += 1;
        continue;
      }

      if (decimals === 0 && uiAmount === 1) continue; // skip single NFTs
      balanceByMint.set(mint, (balanceByMint.get(mint) ?? 0) + uiAmount);
    }

    const totalTokenAccounts = balanceByMint.size;
    const PRIORITY_MINTS = [
      "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
      "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
      "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", // JUP
      "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", // BONK
      "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", // WIF
      "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3", // PYTH
      "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL", // JTO
      "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So", // mSOL
      "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn", // jitoSOL
      "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R", // RAY
    ];

    const delegateMints = rawDelegates.map((d) => d.mint);
    const allMints = Array.from(balanceByMint.keys());
    const prioritized = Array.from(
      new Set([
        ...delegateMints,
        ...PRIORITY_MINTS.filter((m) => balanceByMint.has(m)),
        ...allMints.filter((m) => !PRIORITY_MINTS.includes(m)),
      ])
    ).slice(0, 60);

    const cgMetaMap = await fetchMultiSolanaTokens(prioritized);

    const holdings: WalletTokenHolding[] = [];
    let safeCount = 0;
    let cautionCount = 0;
    let riskyCount = 0;
    let splValueSum = 0;

    for (const mint of prioritized) {
      if (!balanceByMint.has(mint)) continue;
      const balance = balanceByMint.get(mint) ?? 0;
      const meta = cgMetaMap.get(mint);

      if (!meta) {
        riskyCount += 1;
        holdings.push({
          address: mint,
          name: "Unverified Token",
          symbol: `${mint.slice(0, 4)}…`,
          imageUrl: null,
          balance,
          priceUsd: null,
          valueUsd: null,
          liquidityUsd: 0,
          coingeckoCoinId: null,
          status: "risky",
          statusReason: "No CoinGecko pool liquidity found (possible dust or spam)",
        });
        continue;
      }

      const valueUsd = meta.priceUsd !== null ? balance * meta.priceUsd : null;
      if (valueUsd !== null && Number.isFinite(valueUsd) && meta.liquidityUsd >= 5_000) {
        splValueSum += valueUsd;
      }

      let status: "safe" | "caution" | "risky" = "safe";
      let statusReason = "Verified liquidity on CoinGecko";

      if (meta.liquidityUsd >= 250_000 || (meta.coingeckoCoinId && meta.liquidityUsd >= 50_000)) {
        status = "safe";
        statusReason = meta.coingeckoCoinId
          ? "Listed on CoinGecko · deep liquidity"
          : "Deep DEX pool liquidity";
        safeCount += 1;
      } else if (meta.liquidityUsd >= 15_000) {
        status = "caution";
        statusReason = "Moderate liquidity — watch slippage";
        cautionCount += 1;
      } else {
        status = "risky";
        statusReason = "Very thin liquidity — hard to exit";
        riskyCount += 1;
      }

      holdings.push({
        address: mint,
        name: meta.name,
        symbol: meta.symbol,
        imageUrl: meta.imageUrl,
        balance,
        priceUsd: meta.priceUsd,
        valueUsd,
        liquidityUsd: meta.liquidityUsd,
        coingeckoCoinId: meta.coingeckoCoinId,
        status,
        statusReason,
      });
    }

    holdings.sort((a, b) => {
      const aVal = a.liquidityUsd >= 5_000 && a.valueUsd ? a.valueUsd : -1;
      const bVal = b.liquidityUsd >= 5_000 && b.valueUsd ? b.valueUsd : -1;
      if (bVal !== aVal) return bVal - aVal;
      return b.liquidityUsd - a.liquidityUsd;
    });

    // Build honest, 100% onchain Wallet Security & Post-Quantum Audit
    const delegatedApprovals: WalletDelegatedApproval[] = rawDelegates.slice(0, 10).map((d) => ({
      mint: d.mint,
      symbol: cgMetaMap.get(d.mint)?.symbol || `${d.mint.slice(0, 4)}…`,
      delegate: d.delegate,
      delegatedAmount: d.delegatedAmount,
    }));

    const reclaimableRentSol = Number((emptyAccountsCount * RENT_PER_TOKEN_ACCOUNT_SOL).toFixed(4));
    const reclaimableRentUsd = Number((reclaimableRentSol * solUsd).toFixed(2));

    let auditScore = 100;
    if (delegatedApprovals.length > 0) {
      auditScore -= Math.min(55, delegatedApprovals.length * 25);
    }
    if (frozenAccountsCount > 0) {
      auditScore -= Math.min(20, frozenAccountsCount * 10);
    }
    if (emptyAccountsCount >= 10) {
      auditScore -= 6;
    }
    if (riskyCount >= 10) {
      auditScore -= 8;
    }
    auditScore = Math.max(15, Math.min(100, auditScore));

    const verdict: WalletSecurityAudit["verdict"] =
      delegatedApprovals.length > 0 || auditScore < 65
        ? "at_risk"
        : frozenAccountsCount > 0 || auditScore < 85
          ? "attention"
          : "clean";

    const securityAudit: WalletSecurityAudit = {
      score: auditScore,
      verdict,
      delegatedApprovals,
      frozenAccountsCount,
      emptyAccountsCount,
      reclaimableRentSol,
      reclaimableRentUsd,
      hasOnchainActivity,
      postQuantumStatus: hasOnchainActivity ? "active_ed25519" : "unused_ed25519",
      postQuantumHeadline: hasOnchainActivity
        ? "Ed25519 Key Exposed Onchain"
        : "Fresh Ed25519 Address",
      postQuantumAdvice: hasOnchainActivity
        ? "Solana uses Ed25519 (pre-quantum elliptic curve). Keep daily swaps in this hot wallet and move long-term savings to a cold vault or Solana Winternitz hash-based PQ vault."
        : "No outbound Ed25519 signatures detected yet. As Solana Winternitz hash-based vaults roll out, keep long-term holdings separated from daily trading wallets.",
    };

    const report: WalletScanReport = {
      walletAddress: cleanAddress,
      solBalance,
      solValueUsd,
      totalValueUsd: solValueUsd + splValueSum,
      totalTokenAccounts,
      scannedTokensCount: Math.min(totalTokenAccounts, 60),
      safeCount,
      cautionCount,
      riskyCount,
      securityAudit,
      holdings: holdings.slice(0, 24),
      scannedAt: new Date().toISOString(),
    };

    return NextResponse.json(report, {
      headers: {
        "Cache-Control": "public, s-maxage=20, stale-while-revalidate=40",
      },
    });
  } catch (err) {
    console.error("Error in /api/wallet/[address]:", err);
    return NextResponse.json(
      { error: "Unable to scan Solana wallet right now. Please try again." },
      { status: 500 }
    );
  }
}
