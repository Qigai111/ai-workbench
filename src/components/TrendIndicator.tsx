/**
 * 数据可视化组件：趋势指示器
 */

import { TrendingUp, TrendingDown, Minus } from "lucide-react";

export interface TrendIndicatorProps {
  current: number;
  previous?: number;
  format?: "number" | "percent" | "currency";
  currency?: string;
  showIcon?: boolean;
  showDelta?: boolean;
}

/**
 * 趋势指示器组件
 * @example
 * <TrendIndicator current={150} previous={100} format="currency" currency="CNY" />
 */
export function TrendIndicator({
  current,
  previous,
  format = "number",
  currency = "CNY",
  showIcon = true,
  showDelta = true,
}: TrendIndicatorProps) {
  if (previous == null) {
    return <span className="trend-indicator neutral">
      {formatValue(current, format, currency)}
    </span>;
  }

  const delta = current - previous;
  const percentChange = previous !== 0 ? (delta / previous) * 100 : 0;
  const isUp = delta > 0;
  const isDown = delta < 0;
  const isFlat = delta === 0;

  const Icon = isUp ? TrendingUp : isDown ? TrendingDown : Minus;
  const className = `trend-indicator ${isUp ? "up" : isDown ? "down" : "neutral"}`;

  return (
    <span className={className}>
      {showIcon && <Icon size={14} aria-hidden="true" />}
      <span>{formatValue(current, format, currency)}</span>
      {showDelta && !isFlat && (
        <span className="trend-delta">
          {isUp ? "+" : ""}{percentChange.toFixed(1)}%
        </span>
      )}
    </span>
  );
}

function formatValue(value: number, format: "number" | "percent" | "currency", currency: string): string {
  switch (format) {
    case "percent":
      return `${value.toFixed(1)}%`;
    case "currency":
      return `${currency === "CNY" ? "¥" : "$"}${value.toFixed(2)}`;
    default:
      return value.toLocaleString();
  }
}

/**
 * 迷你趋势图（简单的折线图）
 */
export interface MiniChartProps {
  data: number[];
  width?: number;
  height?: number;
  color?: string;
}

export function MiniChart({ data, width = 80, height = 24, color = "var(--cyan)" }: MiniChartProps) {
  if (data.length < 2) return null;

  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;

  const points = data.map((value, index) => {
    const x = (index / (data.length - 1)) * width;
    const y = height - ((value - min) / range) * height;
    return `${x},${y}`;
  }).join(" ");

  return (
    <svg
      className="mini-chart"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
