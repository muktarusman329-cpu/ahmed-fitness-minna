import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeftIcon } from "@/components/ui/Icons";
import { Logo } from "@/components/ui/Logo";
import type { ImageAsset } from "@/config/schema";
import { getContent } from "@/server/content";

const FALLBACK_BACKGROUND: Pick<ImageAsset, "src" | "width" | "height"> = {
  src: "/content/gallery/816770082442571224.jpg",
  width: 736,
  height: 1308,
};

export async function AuthFrame({ children }: { children: ReactNode }) {
  const content = await getContent();
  const background = content.contact.backgroundImage ?? FALLBACK_BACKGROUND;

  return (
    <main className="auth-screen">
      <div className="auth-screen__media" aria-hidden="true">
        <Image
          className="auth-screen__image"
          src={background.src}
          alt=""
          fill
          priority
          sizes="100vw"
        />
      </div>
      <div className="auth-screen__veil" aria-hidden="true" />
      <header className="auth-screen__bar">
        <Logo brand={content.brand} className="auth-screen__logo" priority />
        <Link className="auth-screen__back" href="/">
          <span aria-hidden="true"><ArrowLeftIcon size="micro" /></span>
          Back to the website
        </Link>
      </header>
      <div className="auth-screen__stage">
        <div className="auth-screen__content">{children}</div>
      </div>
    </main>
  );
}
