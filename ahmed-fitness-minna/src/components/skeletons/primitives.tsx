import type { CSSProperties, ReactNode } from "react";

type RegionProps = {
  name: string;
  label: string;
  className?: string;
  children: ReactNode;
};

export function SkeletonRegion({ name, label, className, children }: RegionProps) {
  return (
    <div
      className={["sk-region", className].filter(Boolean).join(" ")}
      data-skeleton={name}
      role="status"
      aria-busy="true"
      aria-live="polite"
    >
      <span className="sr-only">{label}</span>
      <div className="sk-surface" aria-hidden="true">
        {children}
      </div>
    </div>
  );
}

type BlockProps = {
  className?: string;
  style?: CSSProperties;
};

export function SkBlock({ className, style }: BlockProps) {
  return <span className={["sk-block", className].filter(Boolean).join(" ")} style={style} />;
}

export function SkLine({ className, style }: BlockProps) {
  return <SkBlock className={["sk-line", className].filter(Boolean).join(" ")} style={style} />;
}

export function SkCircle({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <SkBlock
      className={["sk-circle", className].filter(Boolean).join(" ")}
      style={{ width: size, height: size }}
    />
  );
}

export function SkPill({ width = 84 }: { width?: number }) {
  return <SkBlock className="sk-pill" style={{ width }} />;
}

export function SkButton({ width = 168 }: { width?: number }) {
  return <SkBlock className="sk-button" style={{ width }} />;
}

export function SkStack({
  children,
  className,
  gap,
}: {
  children: ReactNode;
  className?: string;
  gap?: number;
}) {
  return (
    <div
      className={["sk-stack", className].filter(Boolean).join(" ")}
      style={gap ? { gap } : undefined}
    >
      {children}
    </div>
  );
}

export function SkRow({
  children,
  className,
  justify,
}: {
  children: ReactNode;
  className?: string;
  justify?: "start" | "between" | "end";
}) {
  return (
    <div
      className={["sk-row", className].filter(Boolean).join(" ")}
      style={justify ? { justifyContent: justify } : undefined}
    >
      {children}
    </div>
  );
}

export function SkGrid({
  children,
  columns = 3,
  className,
}: {
  children: ReactNode;
  columns?: 2 | 3 | 4;
  className?: string;
}) {
  return (
    <div className={["sk-grid", `sk-grid--${columns}`, className].filter(Boolean).join(" ")}>
      {children}
    </div>
  );
}

export function SkCard({
  children,
  className,
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div className={["sk-card", className].filter(Boolean).join(" ")} style={style}>
      {children}
    </div>
  );
}

export function SkText({
  lines = 2,
  className,
  widths,
}: {
  lines?: number;
  className?: string;
  widths?: string[];
}) {
  return (
    <SkStack className={className} gap={10}>
      {Array.from({ length: lines }, (_, index) => (
        <SkLine
          key={index}
          style={{ width: widths?.[index] ?? (index === lines - 1 ? "62%" : "100%") }}
        />
      ))}
    </SkStack>
  );
}

export function SkField({ label = "32%" }: { label?: string }) {
  return (
    <SkStack gap={8}>
      <SkLine className="sk-line--sm" style={{ width: label }} />
      <SkBlock className="sk-input" />
    </SkStack>
  );
}

export function SkForm({ fields = 3, columns = 1 }: { fields?: number; columns?: 1 | 2 }) {
  return (
    <SkStack gap={18}>
      <div className={columns === 2 ? "sk-grid sk-grid--2" : "sk-stack"} style={{ gap: 18 }}>
        {Array.from({ length: fields }, (_, index) => (
          <SkField key={index} />
        ))}
      </div>
      <SkButton />
    </SkStack>
  );
}

export function SkTable({
  columns = 5,
  rows = 5,
  template,
  firstCellLines = 2,
}: {
  columns?: number;
  rows?: number;
  template?: string;
  firstCellLines?: number;
}) {
  const columnsTemplate = template ?? `repeat(${columns}, minmax(0, 1fr))`;
  return (
    <div className="sk-table">
      <div className="sk-table__row sk-table__row--head" style={{ gridTemplateColumns: columnsTemplate }}>
        {Array.from({ length: columns }, (_, index) => (
          <SkLine key={index} className="sk-line--sm" style={{ width: `${46 + (index % 3) * 14}%` }} />
        ))}
      </div>
      {Array.from({ length: rows }, (_, rowIndex) => (
        <div
          className="sk-table__row"
          key={rowIndex}
          style={{ gridTemplateColumns: columnsTemplate }}
        >
          {Array.from({ length: columns }, (_, cellIndex) => (
            <SkStack key={cellIndex} gap={6}>
              <SkLine style={{ width: `${72 - (cellIndex % 3) * 12}%` }} />
              {cellIndex === 0 && firstCellLines > 1
                ? Array.from({ length: firstCellLines - 1 }, (_, extra) => (
                    <SkLine
                      key={extra}
                      className="sk-line--sm"
                      style={{ width: `${52 - extra * 10}%` }}
                    />
                  ))
                : null}
            </SkStack>
          ))}
        </div>
      ))}
    </div>
  );
}

export function SkChart({ height = 236 }: { height?: number }) {
  return <SkBlock className="sk-chart" style={{ height }} />;
}

export function SkMedia({
  className,
  height,
}: {
  className?: string;
  height?: number;
}) {
  return (
    <SkBlock
      className={["sk-media", className].filter(Boolean).join(" ")}
      style={height ? { height } : undefined}
    />
  );
}

export function SkCardHeading({ action = true }: { action?: boolean }) {
  return (
    <SkRow justify="between">
      <SkStack gap={8}>
        <SkLine className="sk-line--sm" style={{ width: 92 }} />
        <SkLine className="sk-line--lg" style={{ width: 210 }} />
      </SkStack>
      {action ? <SkPill width={72} /> : null}
    </SkRow>
  );
}

export function SkListRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="sk-list">
      {Array.from({ length: rows }, (_, index) => (
        <div className="sk-list__row" key={index}>
          <SkCircle size={34} />
          <SkStack gap={6} className="sk-list__body">
            <SkLine style={{ width: `${58 + (index % 3) * 8}%` }} />
            <SkLine className="sk-line--sm" style={{ width: "34%" }} />
          </SkStack>
          <SkLine className="sk-line--sm" style={{ width: 44 }} />
        </div>
      ))}
    </div>
  );
}

export function SkHeading({
  width = 210,
  intro = true,
}: {
  width?: number;
  intro?: boolean;
}) {
  return (
    <SkStack gap={10}>
      <SkLine className="sk-line--sm" style={{ width: 104 }} />
      <SkLine className="sk-line--xl" style={{ width: `min(${width}px, 86%)` }} />
      {intro ? <SkLine style={{ width: "min(520px, 92%)" }} /> : null}
    </SkStack>
  );
}
