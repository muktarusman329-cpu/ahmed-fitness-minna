"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Tabs } from "@/components/ui/Tabs";
import { formatNaira } from "@/lib/format";

export type AnalyticsPoint = { month: string; value: number };

type SeriesKey = "growth" | "revenue" | "attendance";

export type AnalyticsData = {
  growth: AnalyticsPoint[] | null;
  revenue: AnalyticsPoint[] | null;
  attendance: AnalyticsPoint[] | null;
};

const SERIES: Array<{
  key: SeriesKey;
  label: string;
  description: string;
  tone: string;
}> = [
  {
    key: "growth",
    label: "Member growth",
    description: "New member accounts over the last six months.",
    tone: "accent",
  },
  {
    key: "revenue",
    label: "Revenue",
    description: "Verified payment volume over the last six months.",
    tone: "dark",
  },
  {
    key: "attendance",
    label: "Attendance",
    description: "Recorded member check-ins over the last six months.",
    tone: "sand",
  },
];

const compactNumber = new Intl.NumberFormat("en-NG", {
  notation: "compact",
  maximumFractionDigits: 1,
});

function formatValue(key: SeriesKey, value: number): string {
  if (key === "revenue") {
    return formatNaira(value / 100);
  }
  return value.toLocaleString("en-NG");
}

function formatAxisValue(key: SeriesKey, value: number): string {
  if (key === "revenue") {
    return `₦${compactNumber.format(value / 100)}`;
  }
  return compactNumber.format(value);
}

function formatMonth(month: string): string {
  const [year, value] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en-NG", { month: "short", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, value - 1, 1)),
  );
}

type ChartPoint = { x: number; y: number; value: number; month: string };

function smoothPath(points: ChartPoint[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  return points.reduce((path, point, index) => {
    if (index === 0) return `M ${point.x} ${point.y}`;
    const previous = points[index - 1];
    const beforePrevious = points[index - 2] ?? previous;
    const next = points[index + 1] ?? point;
    const controlOneX = previous.x + (point.x - beforePrevious.x) / 6;
    const controlOneY = previous.y + (point.y - beforePrevious.y) / 6;
    const controlTwoX = point.x - (next.x - previous.x) / 6;
    const controlTwoY = point.y - (next.y - previous.y) / 6;
    return `${path} C ${controlOneX} ${controlOneY}, ${controlTwoX} ${controlTwoY}, ${point.x} ${point.y}`;
  }, "");
}

export function AnalyticsChart({ data }: { data: AnalyticsData }) {
  const gradientId = useId().replaceAll(":", "");
  const tabIdPrefix = useId().replaceAll(":", "");
  const plotRef = useRef<HTMLDivElement>(null);
  const [measuredWidth, setMeasuredWidth] = useState(760);
  const [requestedKey, setRequestedKey] = useState<SeriesKey | null>(null);

  const availableSeries = SERIES.filter((series) => data[series.key] !== null);
  const activeKey =
    (requestedKey && availableSeries.some((series) => series.key === requestedKey)
      ? requestedKey
      : availableSeries[0]?.key) ?? null;

  useEffect(() => {
    const node = plotRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const nextWidth = Math.round(entry.contentRect.width);
      if (nextWidth > 0) setMeasuredWidth(nextWidth);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [activeKey]);

  if (!activeKey) {
    return (
      <section className="admin-card admin-chart" aria-label="Business analytics">
        <div className="admin-card__heading">
          <div>
            <p className="admin-card__kicker">PERFORMANCE</p>
            <h2>Activity over time</h2>
          </div>
        </div>
        <p className="admin-chart__empty">
          Analytics are not available with your current permissions.
        </p>
      </section>
    );
  }

  const definition = SERIES.find((series) => series.key === activeKey) ?? SERIES[0];
  const values = data[activeKey] ?? [];
  const total = values.reduce((sum, point) => sum + point.value, 0);
  const peak = values.reduce<AnalyticsPoint | null>(
    (current, point) => (current === null || point.value > current.value ? point : current),
    null,
  );
  const maximum = Math.max(1, ...values.map((point) => point.value));

  const width = Math.max(280, measuredWidth);
  const height = 268;
  const padding = { top: 18, right: 20, bottom: 34, left: 16 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const step = values.length > 1 ? plotWidth / (values.length - 1) : 0;
  const points: ChartPoint[] = values.map((point, index) => ({
    x: padding.left + index * step,
    y: padding.top + plotHeight - (point.value / maximum) * plotHeight,
    value: point.value,
    month: point.month,
  }));
  const linePath = smoothPath(points);
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x} ${padding.top + plotHeight} L ${points[0].x} ${padding.top + plotHeight} Z`
      : "";
  const gridLines = [0, 0.5, 1].map((ratio) => ({
    ratio,
    y: padding.top + plotHeight - plotHeight * ratio,
    value: maximum * ratio,
  }));
  const summary = values
    .map((point) => `${formatMonth(point.month)}: ${formatValue(activeKey, point.value)}`)
    .join(", ");

  const chartPanel = (
    <>
      <div className="admin-chart__summary">
        <div>
          <span className="admin-chart__summary-label">Total for period</span>
          <strong>{formatValue(activeKey, total)}</strong>
        </div>
        {peak && peak.value > 0 ? (
          <div className="admin-chart__peak">
            Peak <strong>{formatMonth(peak.month)}</strong>
          </div>
        ) : null}
      </div>

      {values.some((point) => point.value > 0) ? (
        <div
          ref={plotRef}
          className={`admin-chart__plot admin-chart__plot--${definition.tone}`}
          key={activeKey}
        >
          <svg
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={`${definition.label} by month. ${summary}`}
          >
            <defs>
              <linearGradient id={`${gradientId}-fill`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity="0.26" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            {gridLines.map((line) => (
              <g key={line.ratio}>
                <line
                  className="admin-chart__grid"
                  x1={padding.left}
                  x2={width - padding.right}
                  y1={line.y}
                  y2={line.y}
                />
                <text className="admin-chart__axis" x={width - padding.right} y={line.y - 6} textAnchor="end">
                  {formatAxisValue(activeKey, line.value)}
                </text>
              </g>
            ))}
            <path className="admin-chart__area" d={areaPath} fill={`url(#${gradientId}-fill)`} />
            <path className="admin-chart__line" d={linePath} pathLength={1} />
            {points.map((point) => (
              <g key={point.month} className="admin-chart__point">
                <circle cx={point.x} cy={point.y} r="3.4">
                  <title>
                    {formatMonth(point.month)}: {formatValue(activeKey, point.value)}
                  </title>
                </circle>
              </g>
            ))}
            {points.map((point) => (
              <text
                className="admin-chart__month"
                key={`label-${point.month}`}
                x={point.x}
                y={height - 8}
                textAnchor="middle"
              >
                {formatMonth(point.month)}
              </text>
            ))}
          </svg>
        </div>
      ) : (
        <p className="admin-chart__empty">
          There is no recorded {definition.label.toLowerCase()} for this period yet.
        </p>
      )}
    </>
  );

  return (
    <section className="admin-card admin-chart" aria-label="Business analytics">
      <div className="admin-card__heading admin-chart__heading">
        <div>
          <p className="admin-card__kicker">PERFORMANCE</p>
          <h2>Activity over time</h2>
          <p className="admin-chart__description">{definition.description}</p>
        </div>
        <span className="admin-chart__period">Last 6 months</span>
      </div>

      <Tabs
        tabs={availableSeries.map((series) => ({
          id: series.key,
          label: series.label,
          content: chartPanel,
        }))}
        value={activeKey}
        onChange={(id) => setRequestedKey(id as SeriesKey)}
        ariaLabel="Choose a metric"
        idPrefix={tabIdPrefix}
        tabsClassName="admin-chart__tabs"
        tabClassName="admin-chart__tab"
        activeClassName="is-active"
        panelClassName="admin-chart__panel"
      />
    </section>
  );
}
