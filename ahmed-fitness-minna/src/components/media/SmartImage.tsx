"use client";

import Image, { type ImageProps } from "next/image";
import { useEffect, useRef, useState, type CSSProperties } from "react";

type SmartImageProps = ImageProps & {
  /** Extra class applied to the wrapper, not the rendered <img>. */
  wrapperClassName?: string;
};

type ImageState = "idle" | "loading" | "loaded" | "error";

/**
 * next/image with a reserved-size shimmer placeholder, a fade-in once the
 * bitmap is ready and a graceful fallback when loading fails.
 */
export function SmartImage({
  wrapperClassName = "",
  className,
  alt,
  fill,
  width,
  height,
  onLoad,
  onError,
  loading,
  ...rest
}: SmartImageProps) {
  const [state, setState] = useState<ImageState>("idle");
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = imgRef.current;
    if (!img) return;
    if (img.complete) {
      setState(img.naturalWidth > 0 ? "loaded" : "error");
      return;
    }
    setState("loading");
  }, []);

  const wrapperStyle: CSSProperties | undefined =
    !fill && width && height ? { aspectRatio: `${width} / ${height}` } : undefined;

  const informative = Boolean(alt);

  return (
    <span
      className={[
        "smart-image",
        fill ? "smart-image--fill" : "",
        wrapperClassName,
      ]
        .filter(Boolean)
        .join(" ")}
      style={wrapperStyle}
      data-smart-image=""
      data-state={state}
    >
      <span className="smart-image__placeholder" aria-hidden="true" />
      {state === "error" ? (
        <span
          className="smart-image__fallback"
          role={informative ? "img" : undefined}
          aria-label={informative ? alt : undefined}
          aria-hidden={informative ? undefined : true}
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path d="m3 16 5-4 4 3 3-3 6 5" />
            <circle cx="9" cy="9" r="1.4" />
          </svg>
          {informative ? <span>Image unavailable</span> : null}
        </span>
      ) : (
        <Image
          ref={imgRef}
          {...rest}
          fill={fill}
          width={width}
          height={height}
          alt={alt}
          loading={loading}
          className={["smart-image__img", className].filter(Boolean).join(" ")}
          onLoad={(event) => {
            setState("loaded");
            onLoad?.(event);
          }}
          onError={(event) => {
            setState("error");
            onError?.(event);
          }}
        />
      )}
    </span>
  );
}
