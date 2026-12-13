"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Copy, Share2, Zap } from "lucide-react";
import { TokenSafetyReport } from "@/lib/types";

interface BlinkShareCardProps {
  report: TokenSafetyReport;
}

export function BlinkShareCard({ report }: BlinkShareCardProps) {
  const [copiedBlink, setCopiedBlink] = useState(false);
  const [copiedAction, setCopiedAction] = useState(false);

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || "https://klear-delta.vercel.app";

  const actionUrl = `${origin}/api/actions/check?token=${encodeURIComponent(report.address)}`;
  const blinkPreviewPath = `/blink?token=${encodeURIComponent(report.address)}`;
  const blinkShareUrl = `${origin}${blinkPreviewPath}`;

  const copyText = async (text: string, kind: "blink" | "action") => {
    try {
      await navigator.clipboard.writeText(text);
      if (kind === "blink") {
        setCopiedBlink(true);
        setTimeout(() => setCopiedBlink(false), 2000);
      } else {
        setCopiedAction(true);
        setTimeout(() => setCopiedAction(false), 2000);
      }
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="rounded-lg bg-[#121417] p-4">
      <div className="flex items-center gap-2">
        <Zap className="h-4 w-4 text-violet-400" strokeWidth={2.5} />
        <h3 className="text-sm font-bold tracking-tight text-white">Solana Blink</h3>
        <span className="text-xs font-medium text-[#6B7687]">Action v2.1.3</span>
      </div>

      <div className="mt-2 truncate rounded-md bg-[#1A1D21] px-2.5 py-2 font-mono text-[11px] text-[#8A94A6]">
        {actionUrl}
      </div>

      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => copyText(blinkShareUrl, "blink")}
          className="inline-flex items-center justify-center gap-1.5 rounded-md bg-violet-500 px-3 py-2 text-xs font-bold text-white transition hover:bg-violet-400"
        >
          {copiedBlink ? (
            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
          ) : (
            <Copy className="h-3.5 w-3.5" strokeWidth={2.5} />
          )}
          {copiedBlink ? "Copied" : "Copy Blink"}
        </button>
        <Link
          href={blinkPreviewPath}
          className="inline-flex items-center justify-center gap-1 rounded-md bg-[#1A1D21] px-3 py-2 text-xs font-bold text-[#D1D8E3] transition hover:bg-[#23272E] hover:text-white"
        >
          Preview Blink
          <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2.5} />
        </Link>
      </div>

      <button
        type="button"
        onClick={() => copyText(`solana-action:${actionUrl}`, "action")}
        className="mt-1.5 inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[#1A1D21] px-3 py-1.5 text-xs font-semibold text-[#8A94A6] transition hover:bg-[#23272E] hover:text-white"
      >
        {copiedAction ? (
          <Check className="h-3.5 w-3.5 text-emerald-400" strokeWidth={2.5} />
        ) : (
          <Share2 className="h-3.5 w-3.5" strokeWidth={2.5} />
        )}
        {copiedAction ? "Copied solana-action URL" : "Copy raw solana-action URI"}
      </button>
    </div>
  );
}
