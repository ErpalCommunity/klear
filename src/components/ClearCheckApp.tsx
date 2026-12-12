"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Flame,
  Info,
  Loader2,
  Search,
  ShieldAlert,
  ShieldCheck,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import { CoinGeckoBadge } from "./CoinGeckoBadge";
import { KlearLogo } from "./KlearLogo";
import { Sparkline } from "./Sparkline";
import { SafeSwapCard } from "./SafeSwapCard";
import { BlinkShareCard } from "./BlinkShareCard";
import { ConnectWalletButton } from "./SolanaProvider";
import { WalletScannerView } from "./WalletScannerView";
import {
  CheckStatus,
  FiatCurrency,
  FiatRates,
  SearchResultToken,
  TokenSafetyReport,
} from "@/lib/types";

const QUICK_EXAMPLES = [
  {
    symbol: "JUP",
    name: "Jupiter",
    address: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    icon: "https://coin-images.coingecko.com/coins/images/34188/large/jup.png?1704266489",
  },
  {
    symbol: "BONK",
    name: "Bonk",
    address: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    icon: "https://coin-images.coingecko.com/coins/images/28600/large/bonk.jpg?1696527587",
  },
  {
    symbol: "WIF",
    name: "dogwifhat",
    address: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
    icon: "https://coin-images.coingecko.com/coins/images/33566/large/dogwifhat.jpg?1702499428",
  },
  {
    symbol: "PYTH",
    name: "Pyth",
    address: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3",
    icon: "https://coin-images.coingecko.com/coins/images/31924/large/pyth.png?1701245725",
  },
];

const DEFAULT_RATES: FiatRates = {
  solUsd: 100,
  solEur: 92,
  solGbp: 78,
  eurPerUsd: 0.92,
  gbpPerUsd: 0.78,
  updatedAt: "",
};

function currencyMeta(currency: FiatCurrency, rates: FiatRates) {
  if (currency === "eur") return { sym: "€", mult: rates.eurPerUsd };
  if (currency === "gbp") return { sym: "£", mult: rates.gbpPerUsd };
  return { sym: "$", mult: 1 };
}

function formatPrice(
  priceUsd: number | null,
  currency: FiatCurrency,
  rates: FiatRates
): string {
  if (priceUsd === null || !Number.isFinite(priceUsd)) return "—";
  const { sym, mult } = currencyMeta(currency, rates);
  const price = priceUsd * mult;
  if (price >= 1000) return `${sym}${price.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  if (price >= 1) return `${sym}${price.toFixed(2)}`;
  if (price >= 0.01) return `${sym}${price.toFixed(4)}`;
  if (price >= 0.0001) return `${sym}${price.toFixed(6)}`;
  return `${sym}${price.toExponential(2)}`;
}

function formatCompactFiat(
  valueUsd: number | null | undefined,
  currency: FiatCurrency,
  rates: FiatRates
): string {
  if (valueUsd === null || valueUsd === undefined || !Number.isFinite(valueUsd)) return "—";
  const { sym, mult } = currencyMeta(currency, rates);
  const value = valueUsd * mult;
  if (value >= 1_000_000_000) return `${sym}${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `${sym}${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `${sym}${(value / 1_000).toFixed(1)}K`;
  return `${sym}${value.toFixed(2)}`;
}

function looksLikeSolanaAddress(input: string): boolean {
  const s = input.trim();
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
}

function StatusIcon({ status }: { status: CheckStatus }) {
  if (status === "pass")
    return <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-400" strokeWidth={2.5} />;
  if (status === "warn")
    return <AlertTriangle className="h-4.5 w-4.5 shrink-0 text-amber-400" strokeWidth={2.5} />;
  if (status === "fail")
    return <XCircle className="h-4.5 w-4.5 shrink-0 text-rose-400" strokeWidth={2.5} />;
  return <Info className="h-4.5 w-4.5 shrink-0 text-[#7B8698]" strokeWidth={2.5} />;
}

export function ClearCheckApp({ initialToken }: { initialToken?: string }) {
  const [mode, setMode] = useState<"token" | "wallet">("token");
  const [currency, setCurrency] = useState<FiatCurrency>("usd");
  const [rates, setRates] = useState<FiatRates>(DEFAULT_RATES);

  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResultToken[]>([]);
  const [searching, setSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const [trending, setTrending] = useState<SearchResultToken[]>([]);
  const [trendingLoading, setTrendingLoading] = useState(true);

  const [report, setReport] = useState<TokenSafetyReport | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [copiedMint, setCopiedMint] = useState(false);

  const searchContainerRef = useRef<HTMLDivElement>(null);

  const runSafetyCheck = useCallback(async (address: string) => {
    const clean = address.trim();
    if (!clean) return;
    setMode("token");
    setDropdownOpen(false);
    setLoadingReport(true);
    setReportError(null);

    try {
      const res = await fetch(`/api/check/${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) {
        setReport(null);
        setReportError(data.error || "Could not check this token.");
      } else {
        setReport(data as TokenSafetyReport);
        if (typeof window !== "undefined") {
          const url = new URL(window.location.href);
          url.searchParams.set("token", clean);
          window.history.replaceState({}, "", url.toString());
        }
      }
    } catch {
      setReport(null);
      setReportError("Network error while checking token. Please try again.");
    } finally {
      setLoadingReport(false);
    }
  }, []);

  useEffect(() => {
    if (initialToken && looksLikeSolanaAddress(initialToken)) {
      setQuery(initialToken);
      runSafetyCheck(initialToken);
    }
  }, [initialToken, runSafetyCheck]);

  // Fetch live CoinGecko SOL fiat rates + trending Solana pools in parallel
  useEffect(() => {
    fetch("/api/rates")
      .then((r) => r.json())
      .then((d) => {
        if (d && typeof d.solUsd === "number") setRates(d as FiatRates);
      })
      .catch(() => {});

    fetch("/api/trending")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.tokens)) setTrending(d.tokens);
      })
      .catch(() => {})
      .finally(() => setTrendingLoading(false));
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || looksLikeSolanaAddress(trimmed) || trimmed.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
        const data = await res.json();
        setSearchResults(Array.isArray(data.results) ? data.results : []);
        setDropdownOpen(true);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;

    if (looksLikeSolanaAddress(trimmed)) {
      runSafetyCheck(trimmed);
    } else if (searchResults.length > 0) {
      setQuery(searchResults[0].address);
      runSafetyCheck(searchResults[0].address);
    }
  };

  const riskyDemoToken =
    trending.find((t) => t.liquidityUsd > 0 && t.liquidityUsd < 250_000) || trending[0] || null;

  const verdictTheme =
    report?.verdict === "safe"
      ? {
          surface: "bg-[#0F1B16]",
          pill: "bg-emerald-500 text-[#05140C]",
          score: "text-emerald-400",
          Icon: ShieldCheck,
        }
      : report?.verdict === "caution"
        ? {
            surface: "bg-[#1C180E]",
            pill: "bg-amber-400 text-[#1A1303]",
            score: "text-amber-400",
            Icon: AlertTriangle,
          }
        : {
            surface: "bg-[#1E1014]",
            pill: "bg-rose-500 text-white",
            score: "text-rose-400",
            Icon: ShieldAlert,
          };

  const fiatInfo = currencyMeta(currency, rates);

  return (
    <div className="flex min-h-screen flex-col bg-[#08090A] text-[#F5F7FA]">
      {/* Mathematically Symmetric 3-Zone Header */}
      <header className="sticky top-0 z-30 bg-[#08090A]/88 backdrop-blur-md">
        <div className="mx-auto grid max-w-4xl grid-cols-2 items-center gap-3 px-4 py-3 sm:grid-cols-3">
          {/* Left: Geometric Logo + klear */}
          <div className="flex items-center justify-start">
            <button
              type="button"
              onClick={() => {
                setMode("token");
                setReport(null);
                setReportError(null);
                setQuery("");
                if (typeof window !== "undefined") {
                  window.history.replaceState({}, "", "/");
                }
              }}
              className="flex items-center gap-2 text-left transition hover:opacity-90"
            >
              <KlearLogo size={24} />
              <span className="text-base font-bold tracking-[-0.03em] text-white">klear</span>
            </button>
          </div>

          {/* Center: Mode Toggle (Desktop centered, exact h-8 = 32px) */}
          <div className="hidden items-center justify-center sm:flex">
            <div className="inline-flex h-8 items-center rounded-lg bg-[#121417] p-0.5">
              <button
                type="button"
                onClick={() => setMode("token")}
                className={`inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-bold transition ${
                  mode === "token"
                    ? "bg-[#1E2228] text-white"
                    : "text-[#7B8698] hover:text-white"
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2.5} />
                Check Token
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("wallet");
                  if (typeof window !== "undefined") {
                    window.history.replaceState({}, "", "/");
                  }
                }}
                className={`inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-bold transition ${
                  mode === "wallet"
                    ? "bg-[#1E2228] text-white"
                    : "text-[#7B8698] hover:text-white"
                }`}
              >
                <Wallet className="h-3.5 w-3.5" strokeWidth={2.5} />
                Scan Wallet
              </button>
            </div>
          </div>

          {/* Right: Fiat Switcher + Privy Connect (exact h-8 = 32px symmetry) */}
          <div className="flex items-center justify-end gap-2">
            <div className="hidden h-8 items-center rounded-lg bg-[#121417] p-0.5 md:inline-flex">
              {(["usd", "eur", "gbp"] as FiatCurrency[]).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setCurrency(cur)}
                  className={`inline-flex h-7 items-center rounded-md px-2 text-[11px] font-bold uppercase transition ${
                    currency === cur
                      ? "bg-[#1E2228] text-white"
                      : "text-[#6B7687] hover:text-[#A7B2C2]"
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>
            <ConnectWalletButton />
          </div>
        </div>

        {/* Mobile Mode & Fiat Switcher */}
        <div className="flex items-center gap-2 px-4 pb-2 sm:hidden">
          <div className="inline-flex h-8 flex-1 items-center rounded-lg bg-[#121417] p-0.5">
            <button
              type="button"
              onClick={() => setMode("token")}
              className={`h-7 flex-1 rounded-md text-xs font-bold transition ${
                mode === "token" ? "bg-[#1E2228] text-white" : "text-[#7B8698]"
              }`}
            >
              Check Token
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("wallet");
                if (typeof window !== "undefined") {
                  window.history.replaceState({}, "", "/");
                }
              }}
              className={`h-7 flex-1 rounded-md text-xs font-bold transition ${
                mode === "wallet" ? "bg-[#1E2228] text-white" : "text-[#7B8698]"
              }`}
            >
              Scan Wallet
            </button>
          </div>
          <div className="inline-flex h-8 shrink-0 items-center rounded-lg bg-[#121417] p-0.5">
            {(["usd", "eur", "gbp"] as FiatCurrency[]).map((cur) => (
              <button
                key={cur}
                type="button"
                onClick={() => setCurrency(cur)}
                className={`inline-flex h-7 items-center rounded-md px-1.5 text-[11px] font-bold uppercase transition ${
                  currency === cur ? "bg-[#1E2228] text-white" : "text-[#6B7687]"
                }`}
              >
                {cur}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-14 pt-6 sm:pt-9">
        {mode === "wallet" ? (
          <WalletScannerView
            currency={currency}
            rates={rates}
            onInspectToken={(mint) => {
              setQuery(mint);
              runSafetyCheck(mint);
            }}
          />
        ) : (
          <>
            {/* Symmetric Hero + Search */}
            <section className={`mx-auto max-w-2xl text-center ${report ? "mb-6" : "mb-9"}`}>
              <h1
                className={`font-bold tracking-[-0.035em] text-white ${
                  report ? "text-xl sm:text-2xl" : "text-3xl sm:text-5xl"
                }`}
              >
                Check any Solana token before you buy.
              </h1>
              {!report && (
                <p className="mx-auto mt-2.5 max-w-lg text-sm font-medium leading-relaxed text-[#8A94A6] sm:text-base">
                  Instant plain-English safety verdict, live round-trip exit test, safe Jupiter
                  swap, and shareable Solana Blinks.
                </p>
              )}

              {/* Borderless Search Bar */}
              <div ref={searchContainerRef} className="relative mt-4">
                <form onSubmit={handleSubmit} className="relative flex items-center">
                  <Search
                    className="pointer-events-none absolute left-3.5 h-4.5 w-4.5 text-[#6B7687]"
                    strokeWidth={2.5}
                  />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      if (looksLikeSolanaAddress(e.target.value)) {
                        setDropdownOpen(false);
                      }
                    }}
                    onFocus={() => {
                      if (searchResults.length > 0) setDropdownOpen(true);
                    }}
                    placeholder="Paste Solana address or search token (JUP, BONK, WIF...)"
                    className="w-full rounded-lg bg-[#14171B] py-3 pl-10 pr-28 text-sm font-medium text-white outline-none transition placeholder:text-[#5E6878] focus:bg-[#191D22]"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery("");
                        setSearchResults([]);
                        setDropdownOpen(false);
                      }}
                      className="absolute right-[78px] rounded p-1 text-[#6B7687] transition hover:text-white"
                      aria-label="Clear search"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={2.5} />
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={loadingReport || !query.trim()}
                    className="absolute right-1.5 rounded-md bg-white px-3.5 py-1.5 text-xs font-bold text-[#08090A] transition hover:bg-[#E2E8F0] disabled:bg-[#242930] disabled:text-[#5E6878]"
                  >
                    {loadingReport ? (
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2.5} />
                    ) : (
                      "Check"
                    )}
                  </button>
                </form>

                {/* Live Search Dropdown */}
                {dropdownOpen && (searching || searchResults.length > 0) && (
                  <div className="absolute left-0 right-0 top-full z-20 mt-1.5 overflow-hidden rounded-lg bg-[#14171B] p-1 text-left shadow-2xl">
                    {searching && (
                      <div className="flex items-center gap-2 px-3 py-2.5 text-xs font-medium text-[#8A94A6]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2.5} />
                        Searching Solana tokens...
                      </div>
                    )}
                    {!searching &&
                      searchResults.map((item) => (
                        <button
                          key={item.address}
                          type="button"
                          onClick={() => {
                            setQuery(item.address);
                            runSafetyCheck(item.address);
                          }}
                          className="flex w-full items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-left transition hover:bg-[#1E2228]"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            {item.imageUrl ? (
                              <img
                                src={item.imageUrl}
                                alt={item.symbol}
                                className="h-6 w-6 shrink-0 rounded-full bg-[#23272E] object-cover"
                              />
                            ) : (
                              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#23272E] text-[10px] font-bold text-[#A7B2C2]">
                                {item.symbol.slice(0, 2)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-sm font-bold text-white">
                                  {item.symbol}
                                </span>
                                <span className="truncate text-xs font-medium text-[#7B8698]">
                                  {item.name}
                                </span>
                              </div>
                              <div className="text-[11px] font-medium text-[#6B7687]">
                                Liq {formatCompactFiat(item.liquidityUsd, currency, rates)} ·{" "}
                                {item.dex}
                              </div>
                            </div>
                          </div>
                          <div className="shrink-0 text-right tabular-nums">
                            <div className="text-xs font-bold text-white">
                              {formatPrice(item.priceUsd, currency, rates)}
                            </div>
                            {item.priceChange24h !== null && (
                              <div
                                className={`text-[11px] font-bold ${
                                  item.priceChange24h >= 0
                                    ? "text-emerald-400"
                                    : "text-rose-400"
                                }`}
                              >
                                {item.priceChange24h >= 0 ? "+" : ""}
                                {item.priceChange24h.toFixed(1)}%
                              </div>
                            )}
                          </div>
                        </button>
                      ))}
                  </div>
                )}
              </div>

              {/* Centered 1-Click Chips with Original Logos Left of Text */}
              <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                {QUICK_EXAMPLES.map((ex) => (
                  <button
                    key={ex.address}
                    type="button"
                    onClick={() => {
                      setQuery(ex.address);
                      runSafetyCheck(ex.address);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-bold transition ${
                      report?.address === ex.address
                        ? "bg-[#242930] text-white"
                        : "bg-[#14171B] text-[#D8E0EB] hover:bg-[#1E2228] hover:text-white"
                    }`}
                  >
                    <img
                      src={ex.icon}
                      alt={ex.symbol}
                      className="h-4 w-4 rounded-full object-cover"
                    />
                    <span>{ex.symbol}</span>
                  </button>
                ))}

                {riskyDemoToken && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery(riskyDemoToken.address);
                      runSafetyCheck(riskyDemoToken.address);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/12 px-2.5 py-1.5 text-xs font-bold text-amber-300 transition hover:bg-amber-500/20"
                  >
                    {riskyDemoToken.imageUrl ? (
                      <img
                        src={riskyDemoToken.imageUrl}
                        alt={riskyDemoToken.symbol}
                        className="h-4 w-4 rounded-full object-cover"
                      />
                    ) : (
                      <Flame className="h-3.5 w-3.5 text-amber-400" strokeWidth={2.5} />
                    )}
                    <span>{riskyDemoToken.symbol}</span>
                    <span className="text-[10px] font-semibold text-amber-400/80">New</span>
                  </button>
                )}
              </div>
            </section>

            {/* Loading State */}
            {loadingReport && (
              <div className="mx-auto max-w-2xl rounded-lg bg-[#121417] p-8 text-center">
                <Loader2
                  className="mx-auto h-6 w-6 animate-spin text-emerald-400"
                  strokeWidth={2.5}
                />
                <div className="mt-2.5 text-sm font-bold text-white">
                  Running safety checks &amp; live round-trip exit test...
                </div>
                <p className="mt-1 text-xs font-medium text-[#7B8698]">
                  Verifying Solana RPC mint authorities, CoinGecko pools, recent sell pressure,
                  and Jupiter sellability.
                </p>
              </div>
            )}

            {/* Error State */}
            {!loadingReport && reportError && (
              <div className="mx-auto max-w-2xl rounded-lg bg-rose-500/12 p-5 text-center">
                <AlertTriangle
                  className="mx-auto h-6 w-6 text-rose-400"
                  strokeWidth={2.5}
                />
                <div className="mt-2 text-sm font-bold text-rose-200">
                  Couldn&apos;t complete check
                </div>
                <p className="mt-1 text-xs font-medium text-rose-300/90">{reportError}</p>
              </div>
            )}

            {/* Full Token Safety Report */}
            {!loadingReport && report && (
              <div className="space-y-3">
                {/* Verdict Card */}
                <div className={`rounded-lg p-4 sm:p-5 ${verdictTheme.surface}`}>
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div className="flex items-start gap-3.5">
                      <div className="flex w-14 shrink-0 flex-col items-center justify-center rounded-md bg-[#08090A]/50 py-2">
                        <span
                          className={`text-2xl font-extrabold tabular-nums leading-none tracking-tight ${verdictTheme.score}`}
                        >
                          {report.score}
                        </span>
                        <span className="mt-0.5 text-[10px] font-bold text-[#6B7687]">
                          / 100
                        </span>
                      </div>

                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          {report.imageUrl && (
                            <img
                              src={report.imageUrl}
                              alt={report.symbol}
                              className="h-6 w-6 rounded-full bg-[#1A1D21] object-cover"
                            />
                          )}
                          <h2 className="text-lg font-bold tracking-tight text-white sm:text-xl">
                            {report.name}{" "}
                            <span className="font-semibold text-[#7B8698]">
                              {report.symbol}
                            </span>
                          </h2>
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold ${verdictTheme.pill}`}
                          >
                            <verdictTheme.Icon className="h-3.5 w-3.5" strokeWidth={2.5} />
                            {report.headline}
                          </span>
                        </div>
                        <p className="mt-1.5 max-w-xl text-sm font-medium leading-snug text-[#C4CDD9]">
                          {report.plainEnglishSummary}
                        </p>
                      </div>
                    </div>

                    {/* Live Price + Sparkline */}
                    <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end sm:gap-1.5">
                      <div className="text-left sm:text-right">
                        <div className="text-xl font-bold tabular-nums tracking-tight text-white">
                          {formatPrice(report.priceUsd, currency, rates)}
                        </div>
                        {report.priceChange24h !== null && (
                          <div
                            className={`inline-flex items-center text-xs font-bold tabular-nums ${
                              report.priceChange24h >= 0
                                ? "text-emerald-400"
                                : "text-rose-400"
                            }`}
                          >
                            {report.priceChange24h >= 0 ? (
                              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.5} />
                            ) : (
                              <ArrowDownRight className="h-3.5 w-3.5" strokeWidth={2.5} />
                            )}
                            {Math.abs(report.priceChange24h).toFixed(2)}% (24h)
                          </div>
                        )}
                      </div>
                      <Sparkline
                        points={report.ohlcv24h}
                        positive={(report.priceChange24h ?? 0) >= 0}
                      />
                    </div>
                  </div>
                </div>

                {/* Live Round-Trip Exit Reality Bar ("What Happens to $100?") */}
                {report.roundTrip && (
                  <div className="flex flex-col justify-between gap-3 rounded-lg bg-[#121417] px-4 py-3 sm:flex-row sm:items-center">
                    <div className="flex items-start gap-2.5 sm:items-center">
                      <ArrowLeftRight
                        className={`mt-0.5 h-4 w-4 shrink-0 sm:mt-0 ${
                          report.roundTrip.verdict === "clean"
                            ? "text-emerald-400"
                            : report.roundTrip.verdict === "slippage"
                              ? "text-amber-400"
                              : "text-rose-400"
                        }`}
                        strokeWidth={2.5}
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-white">
                            Live Exit Reality Test
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              report.roundTrip.verdict === "clean"
                                ? "bg-emerald-500/15 text-emerald-400"
                                : report.roundTrip.verdict === "slippage"
                                  ? "bg-amber-500/15 text-amber-400"
                                  : "bg-rose-500/15 text-rose-400"
                            }`}
                          >
                            {report.roundTrip.canSell ? "Sellable Now" : "Exit Blocked"}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs font-medium text-[#9AA5B6]">
                          {report.roundTrip.canSell
                            ? `Simulated ${fiatInfo.sym}${Math.round(100 * fiatInfo.mult)} buy → instant sell returns ${fiatInfo.sym}${(report.roundTrip.estimatedReturnUsd * fiatInfo.mult).toFixed(2)} (${report.roundTrip.lossPct.toFixed(2)}% round-trip spread).`
                            : report.roundTrip.summary}
                        </p>
                      </div>
                    </div>

                    {report.roundTrip.canSell && (
                      <div className="flex shrink-0 items-center gap-2 rounded-md bg-[#1A1D21] px-3 py-1.5 text-xs font-bold tabular-nums">
                        <span className="text-[#8A94A6]">
                          {fiatInfo.sym}
                          {Math.round(100 * fiatInfo.mult)}
                        </span>
                        <span className="text-[#5E6878]">→</span>
                        <span
                          className={
                            report.roundTrip.verdict === "clean"
                              ? "text-emerald-400"
                              : report.roundTrip.verdict === "slippage"
                                ? "text-amber-400"
                                : "text-rose-400"
                          }
                        >
                          {fiatInfo.sym}
                          {(report.roundTrip.estimatedReturnUsd * fiatInfo.mult).toFixed(2)}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Symmetric 2-Column Main Grid */}
                <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-12">
                  {/* Left Column: 5 Safety Checks */}
                  <div className="space-y-2.5 lg:col-span-7">
                    {report.checks.map((check) => (
                      <div
                        key={check.id}
                        className="rounded-lg bg-[#121417] p-4 transition hover:bg-[#16191D]"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5">
                            <div className="mt-0.5">
                              <StatusIcon status={check.status} />
                            </div>
                            <div>
                              <div className="text-[11px] font-semibold text-[#7B8698]">
                                {check.question}
                              </div>
                              <div className="mt-0.5 text-sm font-bold tracking-tight text-white">
                                {check.headline}
                              </div>
                              <p className="mt-1 text-xs font-medium leading-relaxed text-[#9AA5B6]">
                                {check.explanation}
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 flex-col items-end">
                            <span className="inline-flex items-center whitespace-nowrap rounded-md bg-[#1A1D21] px-2.5 py-1 text-xs font-bold tabular-nums text-white">
                              {check.metricValue}
                            </span>
                            <span className="mt-1 whitespace-nowrap text-[10px] font-medium text-[#5E6878]">
                              {check.source}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Right Column: Safe Swap + Solana Blink */}
                  <div className="space-y-3 lg:col-span-5">
                    <SafeSwapCard report={report} currency={currency} rates={rates} />
                    <BlinkShareCard report={report} />
                  </div>
                </div>

                {/* Full-Width Symmetric Market Snapshot + CoinGecko Attribution */}
                <div className="rounded-lg bg-[#121417] p-4">
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="rounded-md bg-[#1A1D21] p-3">
                      <div className="text-[11px] font-medium text-[#7B8698]">Liquidity</div>
                      <div className="mt-0.5 text-sm font-bold tabular-nums text-white">
                        {formatCompactFiat(report.totalLiquidityUsd, currency, rates)}
                      </div>
                    </div>
                    <div className="rounded-md bg-[#1A1D21] p-3">
                      <div className="text-[11px] font-medium text-[#7B8698]">24h Volume</div>
                      <div className="mt-0.5 text-sm font-bold tabular-nums text-white">
                        {formatCompactFiat(report.volume24hUsd, currency, rates)}
                      </div>
                    </div>
                    <div className="rounded-md bg-[#1A1D21] p-3">
                      <div className="text-[11px] font-medium text-[#7B8698]">MCap / FDV</div>
                      <div className="mt-0.5 text-sm font-bold tabular-nums text-white">
                        {formatCompactFiat(
                          report.marketCapUsd ?? report.fdvUsd,
                          currency,
                          rates
                        )}
                      </div>
                    </div>
                    <div className="rounded-md bg-[#1A1D21] p-3">
                      <div className="text-[11px] font-medium text-[#7B8698]">Top DEX</div>
                      <div className="mt-0.5 truncate text-sm font-bold text-white">
                        {report.topPool?.dex ?? "Solana DEX"}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <CoinGeckoBadge href={report.coingeckoUrl} />
                    <div className="flex items-center gap-3 font-semibold text-[#8A94A6]">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(report.address).catch(() => {});
                          setCopiedMint(true);
                          setTimeout(() => setCopiedMint(false), 1800);
                        }}
                        className="inline-flex items-center gap-1 font-mono text-[11px] text-[#7B8698] transition hover:text-white"
                        title="Copy token mint address"
                      >
                        <span>
                          {report.address.slice(0, 6)}...{report.address.slice(-6)}
                        </span>
                        {copiedMint ? (
                          <Check className="h-3 w-3 text-emerald-400" strokeWidth={2.5} />
                        ) : (
                          <Copy className="h-3 w-3 opacity-70" strokeWidth={2.5} />
                        )}
                      </button>
                      <a
                        href={`https://solscan.io/token/${report.address}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 hover:text-white"
                      >
                        Solscan
                        <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.5} />
                      </a>
                      <a
                        href={report.coingeckoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-emerald-400 hover:text-emerald-300"
                      >
                        CoinGecko
                        <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.5} />
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Home Screen: Live Trending Solana Tokens */}
            {!report && !loadingReport && (
              <section className="mt-6">
                <div className="mb-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Flame className="h-4 w-4 text-orange-400" strokeWidth={2.5} />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[#8A94A6]">
                      Trending on Solana
                    </h2>
                  </div>
                  <span className="text-[11px] font-medium text-[#5E6878]">
                    Click any token to scan
                  </span>
                </div>

                {trendingLoading ? (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <div key={n} className="h-16 animate-pulse rounded-lg bg-[#121417]" />
                    ))}
                  </div>
                ) : trending.length > 0 ? (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {trending.map((t) => (
                      <button
                        key={t.address}
                        type="button"
                        onClick={() => {
                          setQuery(t.address);
                          runSafetyCheck(t.address);
                        }}
                        className="group flex items-center justify-between gap-2.5 rounded-lg bg-[#121417] p-3 text-left transition hover:bg-[#191D22]"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          {t.imageUrl ? (
                            <img
                              src={t.imageUrl}
                              alt={t.symbol}
                              className="h-8 w-8 shrink-0 rounded-full bg-[#1E2228] object-cover"
                            />
                          ) : (
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1E2228] text-xs font-bold text-[#A7B2C2]">
                              {t.symbol.slice(0, 3)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold tracking-tight text-white group-hover:text-emerald-400">
                              {t.symbol}
                            </div>
                            <div className="truncate text-[11px] font-medium text-[#7B8698]">
                              Liq {formatCompactFiat(t.liquidityUsd, currency, rates)}
                            </div>
                          </div>
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          <div className="text-xs font-bold text-white">
                            {formatPrice(t.priceUsd, currency, rates)}
                          </div>
                          {t.priceChange24h !== null && (
                            <div
                              className={`text-[11px] font-bold ${
                                t.priceChange24h >= 0 ? "text-emerald-400" : "text-rose-400"
                              }`}
                            >
                              {t.priceChange24h >= 0 ? "+" : ""}
                              {t.priceChange24h.toFixed(1)}%
                            </div>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                ) : null}
              </section>
            )}
          </>
        )}
      </main>

      {/* Symmetric Minimal Footer */}
      <footer className="py-6">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-2.5 px-4 text-center sm:flex-row sm:text-left">
          <div className="text-xs font-medium text-[#5E6878]">
            <strong className="font-bold text-[#8A94A6]">klear</strong> · Superteam × CoinGecko
            Long Tail Hackathon · Not financial advice
          </div>
          <CoinGeckoBadge />
        </div>
      </footer>
    </div>
  );
}
