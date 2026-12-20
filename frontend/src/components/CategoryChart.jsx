import { formatCurrency, getCategoryMeta } from "../utils/formatters.js";

export function CategoryChart({ breakdown = [] }) {
  const total = breakdown.reduce((sum, item) => sum + Number(item.totalAmount || 0), 0);
  if (total <= 0) return null;

  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <>
      <div className="chart-container">
        <svg width="190" height="190" viewBox="0 0 180 180" role="img" aria-label="Category spending breakdown chart">
          {breakdown.map((item) => {
            const meta = getCategoryMeta(item.category);
            const frac = Number(item.totalAmount) / total;
            const dash = frac * circumference;
            const currentOffset = offset;
            offset += dash;
            return (
              <circle
                key={item.category}
                cx="90"
                cy="90"
                r={radius}
                fill="none"
                stroke={meta.color}
                strokeWidth="26"
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={-currentOffset}
                transform="rotate(-90 90 90)"
              />
            );
          })}
          <text x="90" y="84" textAnchor="middle" fontSize="11" fill="#64748B" fontWeight="600">
            YOUR SHARE
          </text>
          <text x="90" y="106" textAnchor="middle" fontSize="15" fill="#0F172A" fontWeight="700">
            {formatCurrency(total)}
          </text>
        </svg>
      </div>

      <div className="chart-legend">
        {breakdown.map((item) => {
          const meta = getCategoryMeta(item.category);
          const pct = total > 0 ? Math.round((Number(item.totalAmount) / total) * 100) : 0;
          return (
            <div key={item.category} className="chart-legend__row">
              <span>
                <span className="chart-legend__dot" style={{ background: meta.color }} />
                {meta.label}
              </span>
              <span className="money font-semibold">
                {formatCurrency(item.totalAmount)} <span className="text-muted text-xs">({pct}%)</span>
              </span>
            </div>
          );
        })}
      </div>
    </>
  );
}
