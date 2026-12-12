"use client";

import React from "react";
import { OhlcvPoint } from "@/lib/types";

interface SparklineProps {
  points: OhlcvPoint[];
  positive?: boolean;
}

export function Sparkline({ points, positive = true }: SparklineProps) {
  if (!points || points.length < 2) {
    return (
      <div className="flex h-10 w-28 items-center justify-center rounded-md bg-[#1A1D21] text-[11px] font-medium text-[#6B7687]">
        No 24h chart
      </div>
    );
  }

  const width = 128;
  const height = 38;
  const pad = 3;

  const prices = points.map((p) => p.close);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;

  const coords = points.map((p, idx) => {
    const x = pad + (idx / (points.length - 1)) * (width - pad * 2);
    const y = height - pad - ((p.close - min) / range) * (height - pad * 2);
    return { x, y };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");

  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${height} L ${coords[0].x.toFixed(1)} ${height} Z`;
  const strokeColor = positive ? "#34D399" : "#FB7185";
  const gradId = positive ? "sparkDarkUp" : "sparkDarkDown";

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="overflow-visible"
      aria-label="24 hour price trend"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
