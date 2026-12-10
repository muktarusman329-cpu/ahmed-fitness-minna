import type { ReactNode } from "react";

export default function ReceptionTemplate({ children }: { children: ReactNode }) {
  return <div className="route-transition">{children}</div>;
}
