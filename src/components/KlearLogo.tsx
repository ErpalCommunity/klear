import React from "react";

interface KlearLogoProps {
  size?: number;
  className?: string;
}

/**
 * 4-way symmetrical optical prism mark for klear.
 * Pure floating geometric shape, zero background, zero text.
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
      <defs>
        <linearGradient
          id="klearCoreGrad"
          x1="12"
          y1="12"
          x2="20"
          y2="20"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#6EE7B7" />
          <stop offset="100%" stopColor="#10B981" />
        </linearGradient>
        <linearGradient
          id="klearSideGrad"
          x1="2"
          y1="16"
          x2="30"
          y2="16"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="50%" stopColor="#A7F3D0" />
          <stop offset="100%" stopColor="#34D399" />
        </linearGradient>
      </defs>
      <path d="M16 2L22.5 8.5L19.6 11.4L16 7.8L12.4 11.4L9.5 8.5L16 2Z" fill="#F5F7FA" />
      <path d="M16 30L9.5 23.5L12.4 20.6L16 24.2L19.6 20.6L22.5 23.5L16 30Z" fill="#F5F7FA" />
      <path
        d="M2 16L8.5 9.5L11.4 12.4L7.8 16L11.4 19.6L8.5 22.5L2 16Z"
        fill="url(#klearSideGrad)"
      />
      <path
        d="M30 16L23.5 22.5L20.6 19.6L24.2 16L20.6 12.4L23.5 9.5L30 16Z"
        fill="url(#klearSideGrad)"
      />
      <path d="M16 11.6L20.4 16L16 20.4L11.6 16L16 11.6Z" fill="url(#klearCoreGrad)" />
    </svg>
  );
}
