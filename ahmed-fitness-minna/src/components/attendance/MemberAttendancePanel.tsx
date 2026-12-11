"use client";

import { useEffect, useRef, useState } from "react";
// Aliased: `rasteriseSvgToPng` below needs the DOM `Image` constructor.
import NextImage from "next/image";
import { ClockIcon, DownloadIcon, QrCodeIcon } from "@/components/ui/Icons";
import { QRCodeSVG } from "qrcode.react";
import type { ImageAsset } from "@/config/schema";
import type { AttendanceHistoryEntry } from "@/server/attendance-service";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Feedback } from "@/components/ui/Feedback";
import { Table } from "@/components/ui/Table";
import { useToast } from "@/components/ui/ToastProvider";
import { QR_DOWNLOAD_PIXELS, buildQrRasterDocument } from "@/lib/qr-image";

type Props = {
  initialHistory: AttendanceHistoryEntry[];
  /**
   * Branding baked into the downloaded pass. The mark is fetched only when a member actually
   * downloads, so it never rides in the page payload for members who never press the button.
   */
  passBranding?: {
    wordmark: string;
    logo: ImageAsset | null;
    accent: string;
  } | null;
};

const PASS_FILE_NAME = "membership-qr-pass.png";

/**
 * Inlines the brand mark as a data URI. The saved document is an SVG loaded into a canvas, and an
 * SVG in that position cannot fetch anything, so a plain URL would rasterise to nothing and the
 * download would silently lose its logo.
 */
async function toInlineImageDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("The brand mark could not be read."));
    reader.readAsDataURL(blob);
  });
}

function responseMessage(value: unknown): string | null {
  if (
    typeof value === "object" &&
    value !== null &&
    "message" in value &&
    typeof value.message === "string"
  ) {
    return value.message;
  }
  return null;
}

function readPass(value: unknown): {
  passCode: string | null;
  updatedAt: string | null;
  expiresAt: string | null;
} | null {
  if (
    typeof value !== "object" ||
    value === null ||
    !("passCode" in value) ||
    !("updatedAt" in value) ||
    !("expiresAt" in value)
  ) {
    return null;
  }
  const passCode = value.passCode;
  const updatedAt = value.updatedAt;
  const expiresAt = value.expiresAt;
  if (
    (passCode !== null && typeof passCode !== "string") ||
    (updatedAt !== null && typeof updatedAt !== "string") ||
    (expiresAt !== null && typeof expiresAt !== "string")
  ) {
    return null;
  }
  return { passCode, updatedAt, expiresAt };
}

function formatTime(value: string): string {
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Lagos",
  }).format(new Date(value));
}

/**
 * Rasterises a standalone QR document to a PNG at the document's own pixel size. The canvas is
 * filled white first so a viewer that ignores the SVG background still gets an opaque image.
 */
function rasteriseSvgToPng(svg: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("This browser could not prepare the pass image."));
        return;
      }
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0);
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("This browser could not prepare the pass image."));
      }, "image/png");
    };
    image.onerror = () => reject(new Error("The membership pass could not be rendered."));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

const MEMBER_ATTENDANCE_ICONS = { qr: QrCodeIcon, clock: ClockIcon } as const;

function MemberGlyph({ name }: { name: keyof typeof MEMBER_ATTENDANCE_ICONS }) {
  const Icon = MEMBER_ATTENDANCE_ICONS[name];
  return <Icon size="nav" />;
}

export function MemberAttendancePanel({ initialHistory, passBranding }: Props) {
  const { showToast } = useToast();
  const passSvgRef = useRef<SVGSVGElement | null>(null);
  const logoDataUriRef = useRef<string | null | undefined>(undefined);
  const [passCode, setPassCode] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    setMessage("");
    void fetch("/api/member/attendance/pass", { cache: "no-store" })
      .then(async (response) => {
        const result: unknown = await response.json();
        if (!response.ok) throw new Error(responseMessage(result) ?? "Your pass is unavailable.");
        const pass = readPass(result);
        if (!pass) throw new Error("The membership pass response was invalid.");
        if (active) {
          setPassCode(pass.passCode);
          setUpdatedAt(pass.updatedAt);
          setExpiresAt(pass.expiresAt);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setFailed(true);
          setMessage(error instanceof Error ? error.message : "Your pass is unavailable.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadAttempt]);

  async function generatePass() {
    if (passCode && !window.confirm("Regenerate this QR pass? The previous code will stop working immediately.")) {
      return;
    }
    setBusy(true);
    setFailed(false);
    setMessage("");
    try {
      const response = await fetch("/api/member/attendance/pass", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rotate: true }),
      });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(responseMessage(result) ?? "Your pass could not be generated.");
      const pass = readPass(result);
      if (!pass?.passCode) throw new Error("The generated membership pass was invalid.");
      setPassCode(pass.passCode);
      setUpdatedAt(pass.updatedAt);
      setExpiresAt(pass.expiresAt);
      setMessage(pass.updatedAt ? "Your secure membership pass is ready." : "Your membership pass is ready.");
      showToast({ title: "Membership pass regenerated", description: "Your previous QR code has been replaced.", variant: "success" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Your pass could not be generated.";
      setFailed(true);
      setMessage(message);
      showToast({ title: "Membership pass could not be generated", description: message, variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function resolveLogoDataUri(): Promise<string | null> {
    // The original asset, not the optimizer URL: the saved document needs the artwork's own alpha so
    // the white centre plate stays visible behind it.
    const logoSrc = passBranding?.logo?.src;
    if (!logoSrc) return null;
    if (logoDataUriRef.current !== undefined) return logoDataUriRef.current;
    let inlined: string | null = null;
    try {
      const response = await fetch(logoSrc, { cache: "force-cache" });
      const blob = response.ok ? await response.blob() : null;
      if (blob && /^image\//.test(blob.type)) inlined = await toInlineImageDataUri(blob);
    } catch {
      // A missing mark must not cost the member their pass: the frame and wordmark still apply.
      inlined = null;
    }
    logoDataUriRef.current = inlined;
    return inlined;
  }

  async function downloadPass() {
    const svg = passSvgRef.current;
    if (!svg || !passCode) {
      showToast({
        title: "Pass unavailable",
        description: "Issue a membership QR pass before downloading it.",
        variant: "error",
      });
      return;
    }
    setDownloading(true);
    let objectUrl: string | null = null;
    try {
      const raster = buildQrRasterDocument(new XMLSerializer().serializeToString(svg), {
        pixels: QR_DOWNLOAD_PIXELS,
        branding: passBranding
          ? {
              wordmark: passBranding.wordmark,
              accent: passBranding.accent,
              logoDataUri: await resolveLogoDataUri(),
            }
          : null,
      });
      if (!raster) throw new Error("The membership pass could not be prepared for download.");
      const blob = await rasteriseSvgToPng(raster.svg);
      objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = PASS_FILE_NAME;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      showToast({
        title: "QR pass downloaded",
        description: `${PASS_FILE_NAME} is saved. It carries only your revocable pass token.`,
        variant: "success",
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "The QR pass could not be downloaded.";
      showToast({
        title: "QR pass could not be downloaded",
        description: message,
        variant: "error",
      });
    } finally {
      setDownloading(false);
      // The browser reads the blob after the click returns, so the URL must outlive this frame.
      const url = objectUrl;
      if (url) window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
    }
  }

  return (
    <section
      className="people-card attendance-member-panel member-attendance-panel"
      id="member-pass"
      aria-labelledby="member-attendance-title"
      aria-busy={loading}
    >
      <header className="member-attendance-panel__heading">
        <div>
          <p className="member-kicker">GYM ACCESS</p>
          <h2 id="member-attendance-title">Your membership pass</h2>
          <p>Show your secure pass at reception. Your membership is verified live at every check-in.</p>
        </div>
        <span className="member-attendance-panel__badge">
          <span aria-hidden="true" />
          Server verified
        </span>
      </header>

      {message ? (
        <Feedback tone={failed ? "error" : "info"} className="member-pass-message">
          {message}
        </Feedback>
      ) : null}

      <div className="attendance-member-pass">
        <div className="attendance-member-pass__code">
          {loading ? (
            <div className="member-pass-skeleton" role="status" aria-label="Loading your membership pass">
              <span />
              <span />
              <span />
            </div>
          ) : passCode ? (
            <>
              <div className="attendance-qr">
                <QRCodeSVG
                  ref={passSvgRef}
                  value={passCode}
                  size={220}
                  level="H"
                  title="Membership QR pass"
                />
                {passBranding?.logo ? (
                  <NextImage
                    className="attendance-qr__mark"
                    src={passBranding.logo.src}
                    width={passBranding.logo.width}
                    height={passBranding.logo.height}
                    sizes="56px"
                    alt=""
                  />
                ) : null}
              </div>
              <Button
                variant="secondary"
                icon={<DownloadIcon size="control" />}
                disabled={busy || loading || downloading}
                loading={downloading}
                onClick={() => void downloadPass()}
              >
                {downloading ? "Preparing pass…" : "Download QR Code"}
              </Button>
              <p className="member-pass-private">
                Keep this pass private. Reception verifies your current eligibility separately.
              </p>
              <div className="member-pass-dates">
                {updatedAt ? <time dateTime={updatedAt}>Issued {formatTime(updatedAt)}</time> : null}
                {expiresAt ? <time dateTime={expiresAt}>Expires {formatTime(expiresAt)}</time> : null}
              </div>
            </>
          ) : (
            <EmptyState
              align="center"
              headingLevel={3}
              icon={<MemberGlyph name="qr" />}
              title={updatedAt ? "Your previous QR pass is no longer valid." : "No active QR pass."}
              body="Issue a current pass when you are ready to use reception check-in."
            />
          )}
        </div>
        <div className="attendance-member-pass__actions">
          <p className="member-kicker">PRIVATE GYM ACCESS</p>
          <h3>{passCode ? "Manage your pass" : "Create your pass"}</h3>
          <p>
            Your pass contains a revocable random token, not your name, member number or payment
            information. It expires automatically after 90 days.
          </p>
          <Button
            variant="secondary"
            className="settings-save"
            type="button"
            disabled={busy || loading}
            onClick={() => void generatePass()}
          >
            {busy
              ? "Securing pass…"
              : passCode
                ? "Regenerate QR pass"
                : updatedAt
                  ? "Issue a new QR pass"
                  : "Generate QR pass"}
          </Button>
          {failed && !passCode ? (
            <Button
              variant="secondary"
              type="button"
              disabled={busy || loading}
              onClick={() => setLoadAttempt((attempt) => attempt + 1)}
            >
              Retry loading pass
            </Button>
          ) : null}
        </div>
      </div>

      <div className="member-attendance-history">
        <div className="member-attendance-history__heading">
          <div>
            <p className="member-kicker">YOUR VISITS</p>
            <h3>Attendance history</h3>
          </div>
          <span>
            {initialHistory.length === 50
              ? "Latest 50 visits"
              : `${initialHistory.length} visit${initialHistory.length === 1 ? "" : "s"}`}
          </span>
        </div>
        {initialHistory.length ? (
          <Table variant="admin" label="Attendance history table" className="member-attendance-table">
            <thead>
              <tr><th scope="col">Gym day</th><th scope="col">Checked in</th></tr>
            </thead>
            <tbody>
              {initialHistory.map((entry) => (
                <tr key={`${entry.checkInDate}-${entry.checkedInAt}`}>
                  <td data-label="Gym day">{entry.checkInDate}</td>
                  <td data-label="Checked in">{formatTime(entry.checkedInAt)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState
            size="compact"
            headingLevel={3}
            icon={<MemberGlyph name="clock" />}
            title="No attendance history."
            body="Successful check-ins will appear here after reception verifies your membership."
          />
        )}
      </div>
    </section>
  );
}
