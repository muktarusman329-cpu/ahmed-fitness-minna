import Image from "next/image";
import Link from "next/link";
import type { GymConfig } from "@/config/schema";

type LogoProps = {
  brand: GymConfig["brand"];
  className?: string;
  priority?: boolean;
};

export function Logo({ brand, className, priority = false }: LogoProps) {
  return (
    <Link
      href="/"
      className={`logo${className ? ` ${className}` : ""}`}
      aria-label={`${brand.name} home`}
    >
      {brand.logo ? (
        <Image
          src={brand.logo.src}
          alt=""
          width={brand.logo.width}
          height={brand.logo.height}
          className="logo__mark"
          priority={priority}
        />
      ) : null}
      <span className="logo__text">{brand.shortName}</span>
    </Link>
  );
}
