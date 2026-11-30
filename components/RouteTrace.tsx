export interface RouteTraceProps {
  variant?: "hero" | "mark";
  className?: string;
}

const lanes = [
  { provider: "openai", detail: "gpt-4.1-mini 200 412ms" },
  { provider: "anthropic", detail: "claude-sonnet idle" },
  { provider: "gemini", detail: "gemini-2.5-flash standby" },
  { provider: "custom", detail: "base-url free lane" },
];

function CompactTrace({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 320 448"
      width="100%"
      style={{ height: "auto" }}
      role="img"
      aria-labelledby="route-trace-compact-title route-trace-compact-desc"
      className={className}
    >
      <title id="route-trace-compact-title">Request path through BexxGate</title>
      <desc id="route-trace-compact-desc">
        A client request passes the gate, then tries provider lanes in order until one answers.
      </desc>

      <text x="8" y="14" fontFamily="var(--font-mono)" fontSize="9.5" fill="var(--ink-400)">
        client
      </text>
      <rect x="8" y="22" width="304" height="56" rx="10" fill="var(--surface-card)" stroke="var(--line-subtle)" strokeWidth="1.25" />
      <text x="20" y="44" fontFamily="var(--font-mono)" fontSize="10" fill="var(--ink-700)">
        POST /v1/chat/completions
      </text>
      <text x="20" y="62" fontFamily="var(--font-mono)" fontSize="9.5" fill="var(--ink-500)">
        Authorization: Bearer bexx_...
      </text>

      <path d="M160 78v18" stroke="var(--brand-500)" strokeWidth="2.5" strokeLinecap="round" className="trace-line" />

      <rect x="40" y="96" width="240" height="64" rx="12" fill="var(--brand-50)" stroke="var(--brand-300)" strokeWidth="1.5" />
      <text x="56" y="122" fontFamily="var(--font-display)" fontSize="15" fontWeight="600" fill="var(--ink-900)">
        BexxGate
      </text>
      <text x="56" y="139" fontFamily="var(--font-mono)" fontSize="9.5" fill="var(--ink-500)">
        route + fallback
      </text>
      <text x="56" y="153" fontFamily="var(--font-mono)" fontSize="9" fill="var(--ink-400)">
        key ok, model resolved
      </text>
      <circle cx="262" cy="118" r="4" fill="var(--success-500)" />

      <path d="M160 160v16" stroke="var(--brand-500)" strokeWidth="2.5" strokeLinecap="round" className="trace-line" />

      {lanes.map((lane, i) => {
        const y = 176 + i * 62;
        const active = i === 0;
        return (
          <g key={lane.provider}>
            <path d={`M28 ${y} v62`} stroke="var(--line-strong)" strokeWidth="1.5" strokeLinecap="round" />
            <path
              d={`M28 ${y + 24} h24`}
              stroke={active ? "var(--brand-600)" : "var(--line-strong)"}
              strokeWidth={active ? 2.5 : 1.5}
              strokeLinecap="round"
            />
            <circle cx="28" cy={y + 24} r={active ? 4.5 : 3} fill={active ? "var(--brand-600)" : "var(--line-strong)"} />
            <rect
              x="52"
              y={y}
              width="252"
              height="48"
              rx="10"
              fill={active ? "var(--brand-50)" : "var(--surface-card)"}
              stroke={active ? "var(--brand-300)" : "var(--line-subtle)"}
              strokeWidth="1.25"
            />
            <text
              x="66"
              y={y + 20}
              fontFamily="var(--font-mono)"
              fontSize="10.5"
              fill={active ? "var(--brand-800)" : "var(--ink-600)"}
            >
              {lane.provider}
            </text>
            <text
              x="66"
              y={y + 35}
              fontFamily="var(--font-mono)"
              fontSize="9"
              fill={active ? "var(--brand-700)" : "var(--ink-400)"}
            >
              {lane.detail}
            </text>
            <circle
              cx="288"
              cy={y + 24}
              r="4"
              fill={active ? "var(--success-500)" : i === 1 ? "var(--warning-500)" : "var(--line-strong)"}
            />
          </g>
        );
      })}

      <text x="8" y="436" fontFamily="var(--font-mono)" fontSize="9.5" fill="var(--ink-400)">
        lane 1 answered; lanes 2-4 idle
      </text>
    </svg>
  );
}

export function RouteTrace({ variant = "hero", className }: RouteTraceProps) {
  if (variant === "mark") {
    return (
      <svg
        viewBox="0 0 48 32"
        width="48"
        height="32"
        aria-hidden="true"
        className={className}
        fill="none"
      >
        <path d="M2 16h12" stroke="var(--brand-500)" strokeWidth="2" strokeLinecap="round" />
        <circle cx="16" cy="16" r="3.5" fill="var(--surface-card)" stroke="var(--brand-600)" strokeWidth="2" />
        <path
          d="M20 16h6v-8h10M20 16h6v0h10M20 16h6v8h10"
          stroke="var(--line-strong)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path d="M26 8h10" stroke="var(--brand-600)" strokeWidth="2" strokeLinecap="round" className="trace-pulse" />
      </svg>
    );
  }

  return (
    <>
      <CompactTrace className={["block w-full sm:hidden", className].filter(Boolean).join(" ")} />
      <svg
        viewBox="0 0 620 360"
        width="100%"
        style={{ height: "auto" }}
        role="img"
        aria-labelledby="route-trace-title route-trace-desc"
        className={["hidden w-full sm:block", className].filter(Boolean).join(" ")}
      >
        <title id="route-trace-title">Request path through BexxGate</title>
        <desc id="route-trace-desc">
          A client request enters the gate, is placed on one of four provider lanes, and returns
          from the first lane that answers.
        </desc>

        <defs>
          <linearGradient id="trace-lane-hot" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--brand-400)" />
            <stop offset="100%" stopColor="var(--brand-600)" />
          </linearGradient>
        </defs>

        <g fontFamily="var(--font-mono)" fontSize="10.5" fill="var(--ink-500)">
          <text x="8" y="150">POST /v1/chat/completions</text>
          <text x="8" y="166">Authorization: Bearer bexx_...</text>
        </g>

        <path d="M10 188h108" stroke="var(--line-strong)" strokeWidth="2" strokeLinecap="round" />
        <circle cx="10" cy="188" r="4" fill="var(--brand-500)" />
        <path d="M118 188h14" stroke="var(--brand-500)" strokeWidth="2.5" strokeLinecap="round" className="trace-line" />

        <g>
          <rect
            x="134"
            y="150"
            width="112"
            height="76"
            rx="14"
            fill="var(--surface-card)"
            stroke="var(--brand-300)"
            strokeWidth="1.5"
          />
          <rect x="134" y="150" width="112" height="76" rx="14" fill="none" stroke="var(--brand-600)" strokeWidth="0.5" />
          <text x="152" y="178" fontFamily="var(--font-display)" fontSize="15" fontWeight="600" fill="var(--ink-900)">
            BexxGate
          </text>
          <text x="152" y="196" fontFamily="var(--font-mono)" fontSize="10" fill="var(--ink-500)">
            route + fallback
          </text>
          <circle cx="228" cy="170" r="4" fill="var(--success-500)" />
          <text x="152" y="214" fontFamily="var(--font-mono)" fontSize="9.5" fill="var(--ink-400)">
            key ok, model resolved
          </text>
        </g>

        <path d="M246 188h58" stroke="var(--brand-500)" strokeWidth="2.5" strokeLinecap="round" className="trace-line" />
        <path d="M304 68v240" stroke="var(--line-strong)" strokeWidth="2" strokeLinecap="round" />

        {[68, 148, 228, 308].map((y, i) => {
          const active = i === 0;
          return (
            <g key={y}>
              <path
                d={`M304 ${y} h24`}
                stroke={active ? "url(#trace-lane-hot)" : "var(--line-strong)"}
                strokeWidth={active ? 2.5 : 1.5}
                strokeLinecap="round"
              />
              <circle cx="304" cy={y} r={active ? 4.5 : 3} fill={active ? "var(--brand-600)" : "var(--line-strong)"} />
              <rect
                x="336"
                y={y - 26}
                width="264"
                height="52"
                rx="10"
                fill={active ? "var(--brand-50)" : "var(--surface-card)"}
                stroke={active ? "var(--brand-300)" : "var(--line-subtle)"}
                strokeWidth="1.25"
              />
              <text
                x="354"
                y={y - 6}
                fontFamily="var(--font-mono)"
                fontSize="11"
                fill={active ? "var(--brand-800)" : "var(--ink-600)"}
              >
                {lanes[i].provider}
              </text>
              <text
                x="354"
                y={y + 12}
                fontFamily="var(--font-mono)"
                fontSize="10"
                fill={active ? "var(--brand-700)" : "var(--ink-400)"}
              >
                {lanes[i].detail}
              </text>
              <circle
                cx="582"
                cy={y - 1}
                r="4"
                fill={active ? "var(--success-500)" : i === 1 ? "var(--warning-500)" : "var(--line-strong)"}
              />
            </g>
          );
        })}

        <g fontFamily="var(--font-mono)" fontSize="9.5" fill="var(--ink-400)">
          <text x="336" y="352">lane 1 answered; lanes 2-4 not contacted</text>
          <text x="8" y="352">client</text>
        </g>
      </svg>
    </>
  );
}
