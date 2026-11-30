export interface UsagePoint {
  ts: number;
  label: string;
  requests: number;
  errors: number;
  avgLatency: number;
  tokens: number;
}

function buildLine(values: number[], width: number, height: number, max: number): string {
  if (values.length === 0) return "";
  const stepX = values.length > 1 ? width / (values.length - 1) : width;
  return values
    .map((v, i) => {
      const x = i * stepX;
      const y = height - (max === 0 ? 0 : (v / max) * height);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

function buildArea(values: number[], width: number, height: number, max: number): string {
  const line = buildLine(values, width, height, max);
  if (!line) return "";
  return `${line} L${width},${height} L0,${height} Z`;
}

function tickLabel(ts: number, hours: number): string {
  const d = new Date(ts);
  if (hours <= 24) {
    return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
}

export function UsageChart({ buckets, hours }: { buckets: UsagePoint[]; hours: number }) {
  const width = 700;
  const height = 168;
  const max = Math.max(1, ...buckets.map((b) => b.requests));
  const maxErr = Math.max(1, ...buckets.map((b) => b.errors));
  const requestsLine = buildLine(buckets.map((b) => b.requests), width, height, max);
  const areaPath = buildArea(buckets.map((b) => b.requests), width, height, max);
  const errorLine = buildLine(buckets.map((b) => b.errors), width, height, Math.max(maxErr, 1));

  const ticks = [0, Math.floor(buckets.length / 4), Math.floor(buckets.length / 2), Math.floor((buckets.length * 3) / 4), buckets.length - 1].filter(
    (i, idx, arr) => i >= 0 && buckets[i] && arr.indexOf(i) === idx
  );

  const totalReq = buckets.reduce((a, b) => a + b.requests, 0);
  const totalErr = buckets.reduce((a, b) => a + b.errors, 0);

  return (
    <figure className="m-0">
      <div className="relative">
        <svg
          viewBox={`0 0 ${width} ${height + 26}`}
          width="100%"
 style={{ height: "auto" }}
          role="img"
          aria-label={`Requests over the last ${hours} hours: ${totalReq} requests, ${totalErr} errors.`}
          className="usage-chart overflow-visible"
        >
          <defs>
            <linearGradient id="usage-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--brand-500)" stopOpacity="0.18" />
              <stop offset="100%" stopColor="var(--brand-500)" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {[0.25, 0.5, 0.75, 1].map((ratio) => (
            <line
              key={ratio}
              x1="0"
              x2={width}
              y1={height - height * ratio}
              y2={height - height * ratio}
              stroke="var(--line-subtle)"
              strokeWidth="1"
              strokeDasharray={ratio === 1 ? undefined : "3 5"}
            />
          ))}

          <path d={areaPath} fill="url(#usage-fill)" />
          <path d={requestsLine} fill="none" stroke="var(--brand-600)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {totalErr > 0 && (
            <path
              d={errorLine}
              fill="none"
              stroke="var(--danger-500)"
              strokeWidth="1.5"
              strokeDasharray="4 3"
              strokeLinejoin="round"
              opacity="0.85"
            />
          )}

          {ticks.map((i) => {
            const stepX = buckets.length > 1 ? width / (buckets.length - 1) : width;
            return (
              <text
                key={i}
                x={Math.min(width, i * stepX)}
                y={height + 18}
                textAnchor={i === 0 ? "start" : i === buckets.length - 1 ? "end" : "middle"}
                fontFamily="var(--font-mono)"
                className={i === ticks[0] || i === ticks[ticks.length - 1] ? "chart-tick" : "chart-tick chart-tick-mid"}
                fill="var(--ink-400)"
              >
                {tickLabel(buckets[i].ts, hours)}
              </text>
            );
          })}
        </svg>
      </div>

      <figcaption className="mt-2 flex flex-wrap items-center gap-4 border-t border-line-subtle pt-2.5 text-[11px] text-ink-500">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-[2px] w-4 rounded-full" style={{ background: "var(--brand-600)" }} />
          Requests
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-[2px] w-4 rounded-full border-t border-dashed" style={{ borderColor: "var(--danger-500)" }} />
          Errors
        </span>
        <span className="ml-auto font-mono text-ink-400">
          peak {max} per bucket
        </span>
      </figcaption>
    </figure>
  );
}
