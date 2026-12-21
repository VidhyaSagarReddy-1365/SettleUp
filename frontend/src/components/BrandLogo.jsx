import { useId } from "react";

/**
 * Custom SettleUp brand logo pairing a modern split-ledger rupee emblem with clean wordmark typography.
 */
export function BrandLogo({ variant = "default", showText = true, size = 38 }) {
  const bgGradId = useId();
  const shineGradId = useId();
  const isInverse = variant === "inverse";

  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.65rem" }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 44 44"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        style={{
          flexShrink: 0,
          filter: isInverse ? "none" : "drop-shadow(0 3px 8px rgba(21, 128, 61, 0.28))",
        }}
      >
        <defs>
          <linearGradient id={bgGradId} x1="4" y1="2" x2="40" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={isInverse ? "rgba(255,255,255,0.28)" : "#22C55E"} />
            <stop offset="55%" stopColor={isInverse ? "rgba(255,255,255,0.2)" : "#15803D"} />
            <stop offset="100%" stopColor={isInverse ? "rgba(255,255,255,0.12)" : "#14532D"} />
          </linearGradient>
          <linearGradient id={shineGradId} x1="6" y1="4" x2="26" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>

        <rect
          x="2"
          y="2"
          width="40"
          height="40"
          rx="12"
          fill={`url(#${bgGradId})`}
          stroke={isInverse ? "rgba(255,255,255,0.38)" : "rgba(255,255,255,0.22)"}
          strokeWidth="1.2"
        />
        <rect x="3" y="3" width="38" height="19" rx="10" fill={`url(#${shineGradId})`} />

        {/* Stylized Rupee + Balance Split Mark */}
        <path
          d="M15 13H29M15 18.5H27.5M22.5 13C25.2 13 26.8 14.4 26.8 16.5C26.8 19.2 24.6 21 21 21H17.5L26 31"
          stroke="#FFFFFF"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Accent split dot */}
        <circle cx="30" cy="29.5" r="2.7" fill="#BBF7D0" />
      </svg>

      {showText ? (
        <span className="brand-name" style={isInverse ? { color: "#FFFFFF" } : undefined}>
          Settle<span style={isInverse ? { color: "#BBF7D0" } : undefined}>Up</span>
        </span>
      ) : null}
    </span>
  );
}
