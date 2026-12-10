"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { ChevronDownIcon } from "@/components/ui/Icons";
import { UserAvatar } from "@/components/ui/UserAvatar";

export type ProfileMenuLink = {
  href: string;
  label: string;
};

type Props = {
  name: string;
  email: string;
  image?: string | null;
  links: readonly ProfileMenuLink[];
  onSignOut: () => void | Promise<void>;
};

export function ProfileMenu({ name, email, image, links, onSignOut }: Props) {
  const pathname = usePathname();
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [pathname]);

  useEffect(() => {
    function closeOnOutsidePointer(event: PointerEvent) {
      const details = ref.current;
      if (!details?.open) return;
      if (!details.contains(event.target as Node)) details.open = false;
    }

    function closeOnEscape(event: KeyboardEvent) {
      const details = ref.current;
      if (event.key !== "Escape" || !details?.open) return;
      details.open = false;
      details.querySelector("summary")?.focus();
    }

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  return (
    <details className="workspace-profile-menu" ref={ref}>
      <summary>
        <UserAvatar
          className="workspace-profile-menu__avatar"
          name={name}
          image={image}
        />
        <span className="workspace-profile-menu__name">{name}</span>
        <ChevronDownIcon className="workspace-profile-menu__chevron" size="micro" />
        <span className="sr-only">{`${name}. Open profile menu`}</span>
      </summary>
      <div className="workspace-profile-menu__menu">
        <span>{email}</span>
        {links.map((link) => (
          <Link key={link.href} href={link.href}>
            {link.label}
          </Link>
        ))}
        <Button variant="ghost" onClick={() => void onSignOut()}>
          Sign out
        </Button>
      </div>
    </details>
  );
}
