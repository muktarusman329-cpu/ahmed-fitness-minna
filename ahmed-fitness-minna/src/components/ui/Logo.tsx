import Image from "next/image";
import Link from "next/link";
import type { GymConfig } from "@/config/schema";

type LogoProps = {
  brand: GymConfig["brand"];
  className?: string;
  priority?: boolean;
};

export function Logo({ brand, className, priority = false }: LogoProps) {
  const isWordmark = brand.logo !== null && brand.logo.width / brand.logo.height >= 2;

  return (
    <Link
      href="/"
      className={`logo${isWordmark ? " logo--wordmark" : ""}${className ? ` ${className}` : ""}`}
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
      {!isWordmark ? <span className="logo__text">{brand.shortName}</span> : null}
    </Link>
  );
}
