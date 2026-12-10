"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Logo } from "@/components/ui/Logo";
import { ProfileMenu } from "@/components/workspace/ProfileMenu";
import { authClient } from "@/lib/auth-client";
import { useToast } from "@/components/ui/ToastProvider";
import type { GymConfig } from "@/config/schema";
import type { AuthActor } from "@/server/authz";

type Props = {
  brand: GymConfig["brand"];
  actor: AuthActor;
  dateLabel: string;
  children: ReactNode;
};

export function ReceptionWorkspaceShell({
  brand,
  actor,
  dateLabel,
  children,
}: Props) {
  const router = useRouter();
  const { showToast } = useToast();
  const canOpenAdmin = actor.role === "Owner" || actor.role === "Administrator";

  async function signOut() {
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error("Sign out could not be completed.");
      showToast({ title: "Signed out", variant: "success" });
      router.replace("/login");
    } catch {
      showToast({ title: "Sign out failed", description: "Check your connection and try again.", variant: "error" });
    }
  }

  return (
    <main className="reception-shell">
      <header className="reception-shell__topbar">
        <div className="reception-shell__brand">
          <Logo brand={brand} className="reception-shell__logo" surface="light" />
          <span className="reception-shell__desk">Entrance desk</span>
        </div>
        <div className="reception-shell__actions">
          <time className="reception-shell__date" dateTime={dateLabel}>{dateLabel}</time>
          {canOpenAdmin ? (
            <Link className="reception-shell__admin" href="/admin">
              Admin dashboard
            </Link>
          ) : null}
          <ProfileMenu
            name={actor.name}
            email={actor.email}
            image={actor.image}
            links={[{ href: "/reception/profile", label: "View profile" }]}
            onSignOut={signOut}
          />
        </div>
      </header>

      <div className="reception-shell__content">{children}</div>
    </main>
  );
}
