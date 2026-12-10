import type { ReactNode } from "react";

export default function TrainerTemplate({ children }: { children: ReactNode }) {
  return <div className="route-transition">{children}</div>;
}
