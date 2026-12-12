"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { useKlearWallet } from "./SolanaProvider";
import { FiatCurrency, FiatRates, SwapQuoteResponse, TokenSafetyReport } from "@/lib/types";

const SOL_MINT = "So11111111111111111111111111111111111111112";
const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const SOL_ICON =
  "https://coin-images.coingecko.com/coins/images/21629/large/solana.jpg?1696520989";
const USDC_ICON =
  "https://coin-images.coingecko.com/coins/images/6319/large/usdc.png?1696506694";

interface SafeSwapCardProps {
  report: TokenSafetyReport;
  currency: FiatCurrency;
  rates: FiatRates;
}

const SOL_PRESETS = ["0.1", "0.25", "0.5", "1"];
const USDC_PRESETS = ["10", "25", "50", "100"];

export function SafeSwapCard({ report, currency, rates }: SafeSwapCardProps) {
  const { connected, address, connect, signAndSendSwap } = useKlearWallet();

  const isTargetSol = report.address === SOL_MINT;
  const paySymbol = isTargetSol ? "USDC" : "SOL";
  const payIcon = isTargetSol ? USDC_ICON : SOL_ICON;
  const presets = isTargetSol ? USDC_PRESETS : SOL_PRESETS;

  const [amountIn, setAmountIn] = useState(isTargetSol ? "25" : "0.1");
  const [solBalance, setSolBalance] = useState<number | null>(null);
  const [quote, setQuote] = useState<SwapQuoteResponse | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  const [riskAcknowledged, setRiskAcknowledged] = useState(false);
  const [swapping, setSwapping] = useState(false);
  const [swapError, setSwapError] = useState<string | null>(null);
  const [txSignature, setTxSignature] = useState<string | null>(null);

  // Reset per-token state and default input amount
  useEffect(() => {
    setAmountIn(report.address === SOL_MINT ? "25" : "0.1");
    setRiskAcknowledged(false);
    setSwapError(null);
    setTxSignature(null);
  }, [report.address]);

  // Fetch live SOL balance via server proxy (avoids browser 403 on public mainnet RPC)
  useEffect(() => {
    let active = true;
    if (!address) {
      setSolBalance(null);
      return;
    }
    fetch(`/api/balance/${encodeURIComponent(address)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d && typeof d.sol === "number") {
          setSolBalance(d.sol);
        }
      })
      .catch(() => {
        if (active) setSolBalance(null);
      });
    return () => {
      active = false;
    };
  }, [address, txSignature]);

  const fetchQuote = async (amt: string) => {
    const parsed = Number(amt);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setQuote(null);
      setQuoteError(null);
      return;
    }
    setQuoteLoading(true);
    setQuoteError(null);
    try {
      const params = new URLSearchParams({
        outputMint: report.address,
        inputMint: isTargetSol ? USDC_MINT : SOL_MINT,
        amountSol: amt,
        decimals: String(report.decimals || (isTargetSol ? 9 : 6)),
      });
      const res = await fetch(`/api/swap/quote?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setQuote(null);
        setQuoteError(data.error || "Could not fetch swap quote");
      } else {
        setQuote(data as SwapQuoteResponse);
      }
    } catch {
      setQuote(null);
      setQuoteError("Network error while fetching swap quote.");
    } finally {
      setQuoteLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchQuote(amountIn);
    }, 320);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amountIn, report.address]);

  const handleSwap = async () => {
    if (!connected || !address) {
      connect();
      return;
    }
    if (!quote) return;

    setSwapping(true);
    setSwapError(null);
    setTxSignature(null);

    try {
      const res = await fetch("/api/swap/transaction", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quoteResponse: quote.rawQuote,
          userPublicKey: address,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.swapTransaction) {
        throw new Error(data.error || "Could not prepare Solana swap transaction.");
      }

      const rawTxBytes = Uint8Array.from(atob(data.swapTransaction), (c) => c.charCodeAt(0));
      const signature = await signAndSendSwap(rawTxBytes);

      setTxSignature(signature);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Swap cancelled or failed.";
      setSwapError(msg);
    } finally {
      setSwapping(false);
    }
  };

  const parsedIn = Number(amountIn);
  const insufficientSol =
    !isTargetSol &&
    connected &&
    solBalance !== null &&
    Number.isFinite(parsedIn) &&
    parsedIn > solBalance;

  const isDanger = report.verdict === "danger";
  const swapDisabled =
    swapping ||
    quoteLoading ||
    !quote ||
    insufficientSol ||
    (connected && isDanger && !riskAcknowledged);

  const fiatSymbol = currency === "eur" ? "€" : currency === "gbp" ? "£" : "$";
  const fiatMultiplier =
    currency === "eur" ? rates.eurPerUsd : currency === "gbp" ? rates.gbpPerUsd : 1;
  const solFiatUnit =
    currency === "eur" ? rates.solEur : currency === "gbp" ? rates.solGbp : rates.solUsd;
  const approxFiatStr =
    Number.isFinite(parsedIn) && parsedIn > 0
      ? `≈ ${fiatSymbol}${(isTargetSol ? parsedIn * fiatMultiplier : parsedIn * solFiatUnit).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : null;

  const canUseMax = !isTargetSol && solBalance !== null && solBalance > 0.015;

  return (
    <div className="rounded-lg bg-[#121417] p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-400" strokeWidth={2.5} />
          <h3 className="text-sm font-bold tracking-tight text-white">Safe Swap</h3>
          <span className="text-xs font-medium text-[#6B7687]">Jupiter</span>
        </div>
        <button
          type="button"
          onClick={() => fetchQuote(amountIn)}
          disabled={quoteLoading}
          className="rounded-md p-1 text-[#7B8698] transition hover:bg-[#1A1D21] hover:text-white"
          title="Refresh quote"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${quoteLoading ? "animate-spin" : ""}`}
            strokeWidth={2.5}
          />
        </button>
      </div>

      {/* Pay Input */}
      <div className="mt-2.5 rounded-md bg-[#1A1D21] p-3">
        <div className="flex items-center justify-between text-[11px] font-medium text-[#7B8698]">
          <span>
            You pay{" "}
            {approxFiatStr && (
              <span className="font-semibold tabular-nums text-[#A7B2C2]">({approxFiatStr})</span>
            )}
          </span>
          {!isTargetSol && solBalance !== null && (
            <span className="tabular-nums">Balance {solBalance.toFixed(3)} SOL</span>
          )}
        </div>
        <div className="mt-1 flex items-center justify-between gap-2">
          <input
            type="number"
            min="0.001"
            step={isTargetSol ? "5" : "0.05"}
            value={amountIn}
            onChange={(e) => setAmountIn(e.target.value)}
            className="w-full bg-transparent text-xl font-bold tabular-nums tracking-tight text-white outline-none"
            placeholder={isTargetSol ? "25" : "0.1"}
          />
          <div className="flex shrink-0 items-center gap-1.5 rounded-md bg-[#23272E] px-2 py-1">
            <img
              src={payIcon}
              alt={paySymbol}
              className="h-4 w-4 rounded-full object-cover"
            />
            <span className="text-xs font-bold text-white">{paySymbol}</span>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {presets.map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => setAmountIn(amt)}
              className={`rounded-md px-2 py-1 text-[11px] font-bold tabular-nums transition ${
                amountIn === amt
                  ? "bg-white text-[#08090A]"
                  : "bg-[#23272E] text-[#A7B2C2] hover:bg-[#2C313A] hover:text-white"
              }`}
            >
              {amt}
            </button>
          ))}
          {canUseMax && (
            <button
              type="button"
              onClick={() =>
                setAmountIn(Math.max(0.001, solBalance! - 0.01).toFixed(3))
              }
              className="rounded-md bg-[#23272E] px-2 py-1 text-[11px] font-bold text-emerald-400 transition hover:bg-[#2C313A]"
              title="Leaves 0.01 SOL for network fees"
            >
              Max
            </button>
          )}
        </div>
      </div>

      {/* Receive Output */}
      <div className="mt-2 rounded-md bg-[#1A1D21] p-3">
        <div className="flex items-center justify-between text-[11px] font-medium text-[#7B8698]">
          <span>You receive</span>
          {quote && (
            <span
              className={`tabular-nums ${
                quote.priceImpactPct > 3 ? "font-bold text-rose-400" : "text-[#7B8698]"
              }`}
            >
              Impact{" "}
              {quote.priceImpactPct < 0.01 ? "<0.01%" : `${quote.priceImpactPct.toFixed(2)}%`}
            </span>
          )}
        </div>
        <div className="mt-1 flex items-center justify-between gap-2">
          {quoteLoading ? (
            <div className="flex items-center gap-1.5 py-0.5 text-xs font-medium text-[#7B8698]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2.5} />
              Quoting...
            </div>
          ) : quote ? (
            <span className="truncate text-xl font-bold tabular-nums tracking-tight text-white">
              {quote.outAmountFormatted}
            </span>
          ) : (
            <span className="text-sm font-semibold text-[#556070]">—</span>
          )}
          <div className="flex shrink-0 items-center gap-1.5 rounded-md bg-[#23272E] px-2 py-1">
            {report.imageUrl ? (
              <img
                src={report.imageUrl}
                alt={report.symbol}
                className="h-4 w-4 rounded-full object-cover"
              />
            ) : null}
            <span className="text-xs font-bold text-white">{report.symbol}</span>
          </div>
        </div>
        {quote && (
          <div className="mt-1.5 text-[11px] font-medium text-[#6B7687]">
            Route: {quote.routeLabel}
          </div>
        )}
      </div>

      {quoteError && (
        <p className="mt-2 text-xs font-medium text-rose-400">{quoteError}</p>
      )}

      {/* High-Risk Guard */}
      {isDanger && (
        <label className="mt-2.5 flex cursor-pointer items-start gap-2 rounded-md bg-rose-500/12 p-2.5 text-xs font-medium text-rose-200">
          <input
            type="checkbox"
            checked={riskAcknowledged}
            onChange={(e) => setRiskAcknowledged(e.target.checked)}
            className="mt-0.5 h-3.5 w-3.5 accent-rose-500"
          />
          <span>
            <strong className="font-bold text-rose-300">High-risk token.</strong> Confirm you
            understand the risks before swapping.
          </span>
        </label>
      )}

      {/* Swap CTA */}
      <button
        type="button"
        onClick={handleSwap}
        disabled={connected ? swapDisabled : false}
        className={`mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-md px-3.5 py-2.5 text-sm font-bold tracking-tight transition ${
          !connected
            ? "bg-white text-[#08090A] hover:bg-[#E2E8F0]"
            : isDanger
              ? "bg-rose-500 text-white hover:bg-rose-600 disabled:bg-rose-500/20 disabled:text-rose-300/40"
              : "bg-emerald-500 text-[#05140C] hover:bg-emerald-400 disabled:bg-[#1E2228] disabled:text-[#556070]"
        }`}
      >
        {swapping ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2.5} />
            Confirm in Wallet...
          </>
        ) : !connected ? (
          <>
            <Wallet className="h-4 w-4" strokeWidth={2.5} />
            Connect Wallet to Swap
          </>
        ) : insufficientSol ? (
          <>Insufficient SOL ({solBalance?.toFixed(3)} SOL available)</>
        ) : isDanger ? (
          <>
            <AlertTriangle className="h-4 w-4" strokeWidth={2.5} />
            Swap {amountIn} {paySymbol} Anyway
          </>
        ) : (
          <>
            Swap {amountIn} {paySymbol} for {report.symbol}
            <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
          </>
        )}
      </button>

      {swapError && (
        <div className="mt-2 rounded-md bg-rose-500/12 px-2.5 py-2 text-xs font-medium text-rose-300">
          {swapError}
        </div>
      )}

      {txSignature && (
        <div className="mt-2 rounded-md bg-emerald-500/12 p-2.5 text-xs text-emerald-200">
          <div className="flex items-center gap-1.5 font-bold text-emerald-300">
            <CheckCircle2 className="h-4 w-4" strokeWidth={2.5} />
            Swap submitted on Solana
          </div>
          <a
            href={`https://solscan.io/tx/${txSignature}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-flex items-center gap-1 font-semibold text-emerald-300 underline"
          >
            View on Solscan
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.5} />
          </a>
        </div>
      )}
    </div>
  );
}
