"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Logo } from "@/components/ui/Logo";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { authClient } from "@/lib/auth-client";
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
  const canOpenAdmin = actor.role === "Owner" || actor.role === "Administrator";

  async function signOut() {
    await authClient.signOut();
    router.replace("/login");
  }

  return (
    <main className="reception-shell">
      <header className="reception-shell__topbar">
        <div className="reception-shell__brand">
          <Logo brand={brand} className="reception-shell__logo" />
          <span className="reception-shell__desk">Entrance desk</span>
        </div>
        <div className="reception-shell__actions">
          <time className="reception-shell__date" dateTime={dateLabel}>{dateLabel}</time>
          <Link className="reception-shell__admin" href="/reception/profile">
            My profile
          </Link>
          {canOpenAdmin ? (
            <Link className="reception-shell__admin" href="/admin">
              Admin dashboard
            </Link>
          ) : null}
          <span className="reception-shell__identity">
            <UserAvatar
              className="reception-shell__avatar"
              name={actor.name}
              image={actor.image}
            />
            <span>
              <strong>{actor.name}</strong>
              <small>{actor.role}</small>
            </span>
          </span>
          <button className="reception-shell__signout" type="button" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      </header>

      <div className="reception-shell__content">{children}</div>
    </main>
  );
}
