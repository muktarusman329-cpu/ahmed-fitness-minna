import type react from "react";

type SectionProps = {
  children: react.ReactNode;
  id?: string;
  className?: string;
  tone?: "default" | "surface";
  labelledBy?: string;
};

export function Section({ children, id, className, tone = "default", labelledBy }: SectionProps) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      className={[
        "section",
        tone === "surface" ? "section--surface" : "",
        className
      ].filter((value): value is string => Boolean(value)).join(" ")}
    >
      <div className="container">{children}</div>
    </section>
  );
}