import Image from "next/image";
import Link from "next/link";
import type { GymConfig } from "@/config/schema";

type LogoProps = {
  brand: GymConfig["brand"];
  className?: string;
  priority?: boolean;
  /** "dark" surfaces use the primary lockup; "light" surfaces use the dark-ink lockup. */
  surface?: "dark" | "light";
};

/** The standalone LF symbol, documented as the compact mark for dark surfaces. */
const BUNDLED_MARK = { src: "/content/brand/lamar-mark.png", width: 575, height: 474 };

/**
 * The compact mark for a collapsed sidebar. `.logo-mark` sets the width and lets the height
 * follow, so the ratio here is what keeps the tile undistorted.
 */
export function LogoMark({ brand, surface = "dark" }: { brand: GymConfig["brand"]; surface?: "dark" | "light" }) {
  const logo = brand.logo;
  const asset =
    surface === "light"
      ? { src: brand.favicon, width: 512, height: 512 }
      : // A wordmark in a 34px tile is unreadable, so dark tiles fall back to the symbol.
        logo !== null && logo.width / logo.height < 2
        ? logo
        : BUNDLED_MARK;
  return (
    <Image
      src={asset.src}
      alt=""
      width={asset.width}
      height={asset.height}
      className="logo-mark"
    />
  );
}

export function Logo({ brand, className, priority = false, surface = "dark" }: LogoProps) {
  const asset = surface === "light" ? (brand.logoOnLight ?? brand.logo) : brand.logo;
  const isWordmark = asset !== null && asset.width / asset.height >= 2;

  return (
    <Link
      href="/"
      className={`logo${isWordmark ? " logo--wordmark" : ""}${className ? ` ${className}` : ""}`}
      aria-label={`${brand.name} home`}
    >
      {asset ? (
        <Image
          src={asset.src}
          alt=""
          width={asset.width}
          height={asset.height}
          className="logo__mark"
          priority={priority}
        />
      ) : null}
      {!isWordmark ? <span className="logo__text">{brand.shortName}</span> : null}
    </Link>
  );
}
