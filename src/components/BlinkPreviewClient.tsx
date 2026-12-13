"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Loader2,
  Wallet,
  Zap,
} from "lucide-react";
import { KlearLogo } from "./KlearLogo";
import { CoinGeckoBadge } from "./CoinGeckoBadge";
import { ConnectWalletButton, useKlearWallet } from "./SolanaProvider";

const DEFAULT_TOKEN = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";

interface SolanaActionItem {
  type: string;
  label: string;
  href: string;
  parameters?: Array<{ name: string; label?: string; required?: boolean }>;
}

interface SolanaActionGetResponse {
  type: string;
  icon: string;
  title: string;
  description: string;
  label: string;
  links?: {
    actions: SolanaActionItem[];
  };
}

export function BlinkPreviewClient({ token }: { token?: string }) {
  const mint = token?.trim() || DEFAULT_TOKEN;
  const { connected, address, connect, signAndSendSwap } = useKlearWallet();

  const [actionData, setActionData] = useState<SolanaActionGetResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [customAmount, setCustomAmount] = useState("0.25");
  const [executingLabel, setExecutingLabel] = useState<string | null>(null);
  const [execError, setExecError] = useState<string | null>(null);
  const [txSig, setTxSig] = useState<string | null>(null);
  const [showJson, setShowJson] = useState(false);
  const [copiedApi, setCopiedApi] = useState(false);

  const actionPath = `/api/actions/check?token=${encodeURIComponent(mint)}`;

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetch(actionPath)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || "Failed to load Solana Action.");
        setActionData(data as SolanaActionGetResponse);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Could not load Blink.");
      })
      .finally(() => setLoading(false));
  }, [actionPath]);

  const executeAction = async (href: string, label: string) => {
    if (!connected || !address) {
      connect();
      return;
    }

    setExecutingLabel(label);
    setExecError(null);
    setTxSig(null);

    try {
      const targetUrl = href.replace("{amount}", encodeURIComponent(customAmount.trim() || "0.1"));
      const res = await fetch(targetUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account: address }),
      });
      const data = await res.json();
      if (!res.ok || !data.transaction) {
        throw new Error(data.message || "Failed to build Solana Action transaction.");
      }

      const rawTxBytes = Uint8Array.from(atob(data.transaction), (c) => c.charCodeAt(0));
      const sig = await signAndSendSwap(rawTxBytes);
      setTxSig(sig);
    } catch (err) {
      setExecError(err instanceof Error ? err.message : "Transaction cancelled or failed.");
    } finally {
      setExecutingLabel(null);
    }
  };

  const fullActionUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${actionPath}`
      : `https://klear-delta.vercel.app${actionPath}`;

  const fixedActions = (actionData?.links?.actions || []).filter((a) => !a.parameters?.length);
  const paramAction = (actionData?.links?.actions || []).find((a) => a.parameters?.length);

  return (
    <div className="flex min-h-screen flex-col bg-[#08090A] text-[#F5F7FA]">
      <header className="sticky top-0 z-30 bg-[#08090A]/88 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="flex items-center gap-2 transition hover:opacity-90">
            <KlearLogo size={24} />
            <span className="text-base font-bold tracking-[-0.03em] text-white">klear</span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href={`/?token=${encodeURIComponent(mint)}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#121417] px-3 text-xs font-bold text-[#A7B2C2] transition hover:bg-[#1C2026] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2.5} />
              Full Report
            </Link>
            <ConnectWalletButton />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-8">
        <div className="mb-3 flex items-center justify-between">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-violet-400">
            <Zap className="h-3.5 w-3.5" strokeWidth={2.5} />
            Live Solana Blink Preview
          </div>
          <span className="rounded bg-[#14171B] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#7B8698]">
            Action v2.1.3
          </span>
        </div>

        {loading && (
          <div className="rounded-lg bg-[#121417] p-10 text-center">
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-emerald-400" strokeWidth={2.5} />
            <div className="mt-2.5 text-xs font-bold text-[#A7B2C2]">
              Loading live Solana Action metadata...
            </div>
          </div>
        )}

        {!loading && error && (
          <div className="rounded-lg bg-rose-500/12 p-5 text-center">
            <AlertTriangle className="mx-auto h-6 w-6 text-rose-400" strokeWidth={2.5} />
            <div className="mt-2 text-sm font-bold text-rose-200">{error}</div>
          </div>
        )}

        {!loading && actionData && (
          <div className="rounded-lg bg-[#121417] p-4 shadow-2xl">
            {/* Blink Visual Card Header */}
            <div className="flex items-center gap-3">
              <img
                src={actionData.icon}
                alt="Token"
                className="h-12 w-12 shrink-0 rounded-lg bg-[#1A1D21] object-cover"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#7B8698]">
                  <KlearLogo size={14} />
                  <span>klear · Solana Action</span>
                </div>
                <h1 className="mt-0.5 text-base font-bold leading-snug tracking-tight text-white">
                  {actionData.title}
                </h1>
              </div>
            </div>

            <p className="mt-3 text-xs font-medium leading-relaxed text-[#9AA5B6]">
              {actionData.description}
            </p>

            {/* Fixed Action Buttons */}
            <div className="mt-4 grid grid-cols-2 gap-2">
              {fixedActions.map((act) => (
                <button
                  key={act.href}
                  type="button"
                  disabled={Boolean(executingLabel)}
                  onClick={() => executeAction(act.href, act.label)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md bg-emerald-500 px-3 py-2.5 text-xs font-bold text-[#05140C] transition hover:bg-emerald-400 disabled:opacity-50"
                >
                  {executingLabel === act.label ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2.5} />
                  ) : !connected ? (
                    <Wallet className="h-3.5 w-3.5" strokeWidth={2.5} />
                  ) : null}
                  <span>{act.label}</span>
                </button>
              ))}
            </div>

            {/* Custom Parameter Action */}
            {paramAction && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  executeAction(paramAction.href, paramAction.label);
                }}
                className="mt-2 flex items-center gap-2"
              >
                <input
                  type="number"
                  min="0.001"
                  step="0.05"
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value)}
                  placeholder="Amount in SOL"
                  className="w-full rounded-md bg-[#1A1D21] px-3 py-2 text-xs font-bold tabular-nums text-white outline-none placeholder:text-[#5E6878]"
                />
                <button
                  type="submit"
                  disabled={Boolean(executingLabel)}
                  className="shrink-0 rounded-md bg-white px-3.5 py-2 text-xs font-bold text-[#08090A] transition hover:bg-[#E2E8F0] disabled:opacity-50"
                >
                  {executingLabel === paramAction.label ? "Signing..." : "Swap SOL"}
                </button>
              </form>
            )}

            {execError && (
              <div className="mt-3 rounded-md bg-rose-500/12 px-3 py-2 text-xs font-medium text-rose-300">
                {execError}
              </div>
            )}

            {txSig && (
              <div className="mt-3 rounded-md bg-emerald-500/12 p-3 text-xs text-emerald-200">
                <div className="flex items-center gap-1.5 font-bold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" strokeWidth={2.5} />
                  Blink swap submitted on Solana
                </div>
                <a
                  href={`https://solscan.io/tx/${txSig}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex items-center gap-1 font-semibold text-emerald-300 underline"
                >
                  View on Solscan
                  <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.5} />
                </a>
              </div>
            )}

            {/* Developer / Judge Verification Bar */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-3 text-[11px]">
              <button
                type="button"
                onClick={() => setShowJson((v) => !v)}
                className="inline-flex items-center gap-1 font-bold text-[#8A94A6] transition hover:text-white"
              >
                <Code2 className="h-3.5 w-3.5" strokeWidth={2.5} />
                {showJson ? "Hide Action JSON" : "Inspect Action JSON"}
              </button>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(fullActionUrl).catch(() => {});
                    setCopiedApi(true);
                    setTimeout(() => setCopiedApi(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-[#8A94A6] transition hover:text-white"
                >
                  {copiedApi ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" strokeWidth={2.5} />
                  ) : (
                    <Copy className="h-3.5 w-3.5" strokeWidth={2.5} />
                  )}
                  {copiedApi ? "Copied API" : "Copy Action URL"}
                </button>
                <a
                  href="/actions.json"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 font-semibold text-violet-400 hover:text-violet-300"
                >
                  actions.json
                  <ArrowUpRight className="h-3 w-3" strokeWidth={2.5} />
                </a>
              </div>
            </div>

            {showJson && (
              <pre className="mt-2.5 max-h-56 overflow-auto rounded-md bg-[#0B0D0F] p-3 font-mono text-[10px] leading-relaxed text-[#A7B2C2]">
                {JSON.stringify(actionData, null, 2)}
              </pre>
            )}
          </div>
        )}
      </main>

      <footer className="py-6">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-between gap-2.5 px-4 text-center sm:flex-row sm:text-left">
          <div className="text-xs font-medium text-[#5E6878]">
            <strong className="font-bold text-[#8A94A6]">klear</strong> · Solana Actions v2.1.3
            Blink
          </div>
          <CoinGeckoBadge />
        </div>
      </footer>
    </div>
  );
}
