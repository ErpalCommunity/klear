import React from "react";
import { ArrowUpRight } from "lucide-react";

interface CoinGeckoBadgeProps {
  href?: string;
}

export function CoinGeckoBadge({
  href = "https://www.coingecko.com?utm_source=klear&utm_medium=referral",
}: CoinGeckoBadgeProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex h-8 items-center gap-2 rounded-lg bg-[#14171B] px-2.5 text-xs font-semibold text-[#A7B2C2] transition hover:bg-[#1C2026] hover:text-white"
    >
      <img
        src="/coingecko.png"
        alt="CoinGecko"
        className="h-4 w-4 shrink-0 rounded-full object-cover"
      />
      <span>Data provided by CoinGecko</span>
      <ArrowUpRight className="h-3.5 w-3.5 opacity-70" strokeWidth={2.5} />
    </a>
  );
}
