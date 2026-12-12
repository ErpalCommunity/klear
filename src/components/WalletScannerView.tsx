"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Coins,
  Cpu,
  KeyRound,
  Loader2,
  Lock,
  Search,
  ShieldAlert,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";
import { CoinGeckoBadge } from "./CoinGeckoBadge";
import { useKlearWallet } from "./SolanaProvider";
import { FiatCurrency, FiatRates, WalletScanReport } from "@/lib/types";

const SOL_ICON =
  "https://coin-images.coingecko.com/coins/images/21629/large/solana.jpg?1696520989";

const SAMPLE_WALLETS = [
  {
    label: "toly.sol",
    address: "86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY",
  },
  {
    label: "Clean Wallet",
    address: "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg",
  },
];

interface WalletScannerViewProps {
  currency: FiatCurrency;
  rates: FiatRates;
  onInspectToken: (mintAddress: string) => void;
}

function formatFiat(usd: number | null | undefined, currency: FiatCurrency, rates: FiatRates): string {
  if (usd === null || usd === undefined || !Number.isFinite(usd)) return "—";
  const mult =
    currency === "eur" ? rates.eurPerUsd : currency === "gbp" ? rates.gbpPerUsd : 1;
  const sym = currency === "eur" ? "€" : currency === "gbp" ? "£" : "$";
  const val = usd * mult;
  if (val >= 1_000_000) return `${sym}${(val / 1_000_000).toFixed(2)}M`;
  if (val >= 1_000) return `${sym}${val.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  if (val >= 1) return `${sym}${val.toFixed(2)}`;
  if (val >= 0.01) return `${sym}${val.toFixed(2)}`;
  return `<${sym}0.01`;
}

function formatBalance(bal: number): string {
  if (bal >= 1_000_000) return `${(bal / 1_000_000).toFixed(2)}M`;
  if (bal >= 1_000) return `${(bal / 1_000).toFixed(1)}K`;
  if (bal >= 1) return bal.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return bal.toPrecision(3);
}

export function WalletScannerView({
  currency,
  rates,
  onInspectToken,
}: WalletScannerViewProps) {
  const { connected, address: connectedAddress, connect } = useKlearWallet();
  const [walletInput, setWalletInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scan, setScan] = useState<WalletScanReport | null>(null);

  const runScan = useCallback(async (addr: string) => {
    const clean = addr.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/wallet/${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) {
        setScan(null);
        setError(data.error || "Could not scan wallet.");
      } else {
        setScan(data as WalletScanReport);
      }
    } catch {
      setScan(null);
      setError("Network error while scanning Solana wallet.");
    } finally {
      setLoading(false);
    }
  }, []);

  // Auto-fill if user just connected Privy wallet and hasn't scanned yet
  useEffect(() => {
    if (connected && connectedAddress && !scan && !walletInput) {
      setWalletInput(connectedAddress);
      runScan(connectedAddress);
    }
  }, [connected, connectedAddress, scan, walletInput, runScan]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (walletInput.trim()) runScan(walletInput.trim());
  };

  return (
    <div className="space-y-5">
      {/* Centered Hero + Wallet Input */}
      <section className="mx-auto max-w-2xl text-center">
        <h1
          className={`font-bold tracking-[-0.035em] text-white ${
            scan ? "text-xl sm:text-2xl" : "text-3xl sm:text-5xl"
          }`}
        >
          Scan any Solana wallet for hidden risks.
        </h1>
        {!scan && (
          <p className="mx-auto mt-2.5 max-w-lg text-sm font-medium leading-relaxed text-[#8A94A6] sm:text-base">
            Connect with Privy or paste any Solana address. We price every token via CoinGecko
            Onchain API and flag low-liquidity or spam tokens in seconds.
          </p>
        )}

        <form onSubmit={handleSubmit} className="relative mt-4 flex items-center">
          <Search
            className="pointer-events-none absolute left-3.5 h-4.5 w-4.5 text-[#6B7687]"
            strokeWidth={2.5}
          />
          <input
            type="text"
            value={walletInput}
            onChange={(e) => setWalletInput(e.target.value)}
            placeholder="Paste any Solana wallet address..."
            className="w-full rounded-lg bg-[#14171B] py-3 pl-10 pr-28 text-sm font-medium text-white outline-none transition placeholder:text-[#5E6878] focus:bg-[#191D22]"
          />
          {walletInput && (
            <button
              type="button"
              onClick={() => setWalletInput("")}
              className="absolute right-[72px] rounded p-1 text-[#6B7687] transition hover:text-white"
              aria-label="Clear wallet address"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2.5} />
            </button>
          )}
          <button
            type="submit"
            disabled={loading || !walletInput.trim()}
            className="absolute right-1.5 rounded-md bg-white px-3.5 py-1.5 text-xs font-bold text-[#08090A] transition hover:bg-[#E2E8F0] disabled:bg-[#242930] disabled:text-[#5E6878]"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2.5} /> : "Scan"}
          </button>
        </form>

        {/* Quick Action Chips */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
          {connected && connectedAddress ? (
            <button
              type="button"
              onClick={() => {
                setWalletInput(connectedAddress);
                runScan(connectedAddress);
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/15 px-2.5 py-1.5 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/25"
            >
              <Wallet className="h-3.5 w-3.5" strokeWidth={2.5} />
              Scan My Privy Wallet
            </button>
          ) : (
            <button
              type="button"
              onClick={connect}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/15 px-2.5 py-1.5 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/25"
            >
              <Wallet className="h-3.5 w-3.5" strokeWidth={2.5} />
              Connect Privy Wallet
            </button>
          )}

          {SAMPLE_WALLETS.map((sample) => (
            <button
              key={sample.address}
              type="button"
              onClick={() => {
                setWalletInput(sample.address);
                runScan(sample.address);
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#14171B] px-2.5 py-1.5 text-xs font-bold text-[#E2E8F0] transition hover:bg-[#1E2228] hover:text-white"
            >
              <img
                src={SOL_ICON}
                alt="SOL"
                className="h-3.5 w-3.5 rounded-full object-cover"
              />
              <span>Try {sample.label}</span>
            </button>
          ))}
        </div>
      </section>

      {loading && (
        <div className="mx-auto max-w-2xl rounded-lg bg-[#121417] p-8 text-center">
          <Loader2
            className="mx-auto h-6 w-6 animate-spin text-emerald-400"
            strokeWidth={2.5}
          />
          <div className="mt-2.5 text-sm font-bold text-white">
            Scanning Solana wallet &amp; pricing via CoinGecko...
          </div>
          <p className="mt-1 text-xs font-medium text-[#7B8698]">
            Reading live SPL token accounts onchain and checking pool liquidity for every holding.
          </p>
        </div>
      )}

      {!loading && error && (
        <div className="mx-auto max-w-2xl rounded-lg bg-rose-500/12 p-5 text-center">
          <AlertTriangle className="mx-auto h-6 w-6 text-rose-400" strokeWidth={2.5} />
          <div className="mt-2 text-sm font-bold text-rose-200">{error}</div>
        </div>
      )}

      {!loading && scan && (
        <div className="space-y-3">
          {/* Symmetric 3-Column Portfolio Summary */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-[#121417] p-4">
              <div className="text-xs font-semibold text-[#7B8698]">Estimated Liquid Value</div>
              <div className="mt-1 text-2xl font-extrabold tabular-nums tracking-tight text-white">
                {formatFiat(scan.totalValueUsd, currency, rates)}
              </div>
              <div className="mt-1 font-mono text-[11px] text-[#5E6878]">
                {scan.walletAddress.slice(0, 6)}...{scan.walletAddress.slice(-6)}
              </div>
            </div>

            <div className="rounded-lg bg-[#121417] p-4">
              <div className="text-xs font-semibold text-[#7B8698]">Native SOL Balance</div>
              <div className="mt-1 flex items-center gap-2">
                <img
                  src={SOL_ICON}
                  alt="SOL"
                  className="h-5 w-5 rounded-full object-cover"
                />
                <span className="text-2xl font-extrabold tabular-nums tracking-tight text-white">
                  {scan.solBalance.toFixed(2)} SOL
                </span>
              </div>
              <div className="mt-1 text-xs font-medium tabular-nums text-[#7B8698]">
                ≈ {formatFiat(scan.solValueUsd, currency, rates)}
              </div>
            </div>

            <div className="rounded-lg bg-[#121417] p-4">
              <div className="text-xs font-semibold text-[#7B8698]">Token Safety Breakdown</div>
              <div className="mt-2 flex items-center gap-2 text-xs font-bold tabular-nums">
                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded bg-emerald-500/12 px-1.5 py-0.5 text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
                  {scan.safeCount} Safe
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded bg-amber-500/12 px-1.5 py-0.5 text-amber-400">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
                  {scan.cautionCount} Caution
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded bg-rose-500/12 px-1.5 py-0.5 text-rose-400">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
                  {scan.riskyCount} Risky
                </span>
              </div>
              <div className="mt-2 text-[11px] font-medium text-[#5E6878]">
                Scanned {scan.scannedTokensCount} of {scan.totalTokenAccounts} SPL tokens
              </div>
            </div>
          </div>

          {/* Onchain Wallet Vulnerability & Post-Quantum Readiness Audit */}
          {scan.securityAudit && (
            <div className="rounded-lg bg-[#121417] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck
                    className={`h-4 w-4 ${
                      scan.securityAudit.verdict === "clean"
                        ? "text-emerald-400"
                        : scan.securityAudit.verdict === "attention"
                          ? "text-amber-400"
                          : "text-rose-400"
                    }`}
                    strokeWidth={2.5}
                  />
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#8A94A6]">
                    Wallet Vulnerability &amp; Post-Quantum Audit
                  </h2>
                </div>
                <span
                  className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                    scan.securityAudit.verdict === "clean"
                      ? "bg-emerald-500/15 text-emerald-400"
                      : scan.securityAudit.verdict === "attention"
                        ? "bg-amber-500/15 text-amber-400"
                        : "bg-rose-500/15 text-rose-400"
                  }`}
                >
                  Health {scan.securityAudit.score}/100
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {/* 1. Active Token Approvals (Delegates) */}
                <div className="rounded-md bg-[#1A1D21] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                      <KeyRound
                        className={`h-3.5 w-3.5 ${
                          scan.securityAudit.delegatedApprovals.length === 0
                            ? "text-emerald-400"
                            : "text-rose-400"
                        }`}
                        strokeWidth={2.5}
                      />
                      <span>Token Approvals (Delegates)</span>
                    </div>
                    <span
                      className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                        scan.securityAudit.delegatedApprovals.length === 0
                          ? "bg-emerald-500/15 text-emerald-400"
                          : "bg-rose-500/15 text-rose-400"
                      }`}
                    >
                      {scan.securityAudit.delegatedApprovals.length === 0
                        ? "None Active"
                        : `${scan.securityAudit.delegatedApprovals.length} Active`}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] font-medium leading-relaxed text-[#8A94A6]">
                    {scan.securityAudit.delegatedApprovals.length === 0
                      ? "No third-party dApps have delegated permission to spend tokens from this wallet."
                      : `Warning: ${scan.securityAudit.delegatedApprovals.map((d) => d.symbol).join(", ")} have active delegate approvals. Revoke unused approvals in your wallet settings.`}
                  </p>
                </div>

                {/* 2. Frozen Token Accounts */}
                <div className="rounded-md bg-[#1A1D21] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                      <Lock
                        className={`h-3.5 w-3.5 ${
                          scan.securityAudit.frozenAccountsCount === 0
                            ? "text-emerald-400"
                            : "text-amber-400"
                        }`}
                        strokeWidth={2.5}
                      />
                      <span>Frozen Token Accounts</span>
                    </div>
                    <span
                      className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                        scan.securityAudit.frozenAccountsCount === 0
                          ? "bg-emerald-500/15 text-emerald-400"
                          : "bg-amber-500/15 text-amber-400"
                      }`}
                    >
                      {scan.securityAudit.frozenAccountsCount === 0
                        ? "0 Frozen"
                        : `${scan.securityAudit.frozenAccountsCount} Frozen`}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] font-medium leading-relaxed text-[#8A94A6]">
                    {scan.securityAudit.frozenAccountsCount === 0
                      ? "None of your SPL token accounts are frozen by an issuer freeze authority."
                      : `${scan.securityAudit.frozenAccountsCount} token account(s) are locked by their issuer and cannot be transferred or sold.`}
                  </p>
                </div>

                {/* 3. Reclaimable Rent */}
                <div className="rounded-md bg-[#1A1D21] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                      <Coins className="h-3.5 w-3.5 text-emerald-400" strokeWidth={2.5} />
                      <span>Empty Accounts (Locked Rent)</span>
                    </div>
                    <span className="whitespace-nowrap rounded bg-[#23272E] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white">
                      {scan.securityAudit.emptyAccountsCount} ·{" "}
                      {scan.securityAudit.reclaimableRentSol.toFixed(3)} SOL
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] font-medium leading-relaxed text-[#8A94A6]">
                    {scan.securityAudit.emptyAccountsCount > 0
                      ? `You have ${scan.securityAudit.emptyAccountsCount} zero-balance token accounts locking ~${formatFiat(scan.securityAudit.reclaimableRentUsd, currency, rates)} in reclaimable SOL rent.`
                      : "Clean wallet — no SOL rent locked in empty SPL token accounts."}
                  </p>
                </div>

                {/* 4. Post-Quantum Readiness (Ed25519 Exposure) */}
                <div className="rounded-md bg-[#1A1D21] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                      <Cpu className="h-3.5 w-3.5 text-violet-400" strokeWidth={2.5} />
                      <span>Post-Quantum Readiness</span>
                    </div>
                    <span className="whitespace-nowrap rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-bold text-violet-300">
                      {scan.securityAudit.postQuantumHeadline}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] font-medium leading-relaxed text-[#8A94A6]">
                    {scan.securityAudit.postQuantumAdvice}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Holdings List */}
          <div className="rounded-lg bg-[#121417] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#8A94A6]">
                Wallet Holdings — Click any token for full 5-point safety check
              </h2>
              <CoinGeckoBadge />
            </div>

            {scan.holdings.length === 0 ? (
              <div className="rounded-md bg-[#1A1D21] p-5 text-center text-xs font-medium text-[#7B8698]">
                No SPL token balances found in this wallet.
              </div>
            ) : (
              <div className="space-y-1.5">
                {scan.holdings.map((h) => (
                  <div
                    key={h.address}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-[#1A1D21] px-3 py-2.5 transition hover:bg-[#21252B]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {h.imageUrl ? (
                        <img
                          src={h.imageUrl}
                          alt={h.symbol}
                          className="h-7 w-7 shrink-0 rounded-full bg-[#262B33] object-cover"
                        />
                      ) : (
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#262B33] text-[10px] font-bold text-[#8A94A6]">
                          {h.symbol.slice(0, 2)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-bold text-white">
                            {h.symbol}
                          </span>
                          <span className="truncate text-xs font-medium text-[#7B8698]">
                            {h.name}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              h.status === "safe"
                                ? "bg-emerald-500/15 text-emerald-400"
                                : h.status === "caution"
                                  ? "bg-amber-500/15 text-amber-400"
                                  : "bg-rose-500/15 text-rose-400"
                            }`}
                          >
                            {h.status === "safe"
                              ? "Safe"
                              : h.status === "caution"
                                ? "Caution"
                                : "Risky"}
                          </span>
                        </div>
                        <div className="truncate text-[11px] font-medium text-[#6B7687]">
                          {h.statusReason}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-4">
                      <div className="text-right tabular-nums">
                        <div className="text-xs font-bold text-white">
                          {h.liquidityUsd >= 5_000
                            ? formatFiat(h.valueUsd, currency, rates)
                            : "Illiquid"}
                        </div>
                        <div className="text-[11px] font-medium text-[#7B8698]">
                          {formatBalance(h.balance)} {h.symbol}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onInspectToken(h.address)}
                        className="inline-flex items-center gap-1 rounded-md bg-[#272C34] px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-white hover:text-[#08090A]"
                      >
                        Check
                        <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.5} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
