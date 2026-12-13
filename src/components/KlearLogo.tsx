import React from "react";

interface KlearLogoProps {
  size?: number;
  className?: string;
}

/**
 * Ultra-clean Swiss-minimal optical lens mark for klear.
 * One pure white geometric diamond aperture + one emerald center focus dot.
 */
export function KlearLogo({ size = 24, className = "" }: KlearLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="6.5"
        y="6.5"
        width="19"
        height="19"
        rx="4.5"
        transform="rotate(45 16 16)"
        stroke="#F5F7FA"
        strokeWidth="3.2"
      />
      <circle cx="16" cy="16" r="3.4" fill="#10B981" />
    </svg>
  );
}
