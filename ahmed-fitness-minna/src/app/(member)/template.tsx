import type { ReactNode } from "react";

export default function MemberTemplate({ children }: { children: ReactNode }) {
  return <div className="route-transition">{children}</div>;
}
