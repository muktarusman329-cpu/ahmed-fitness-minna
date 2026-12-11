"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { avatarInitials, safeAvatarImage } from "@/lib/avatar";
import { useToast } from "@/components/ui/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Feedback } from "@/components/ui/Feedback";
import { ImageIcon, SpinnerIcon } from "@/components/ui/Icons";

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

type Props = {
  name: string;
  email: string;
  role: string;
  initialImage?: string | null;
  maxBytes: number;
};

type UploadResponse = {
  ok?: boolean;
  message?: string;
  asset?: { src?: string };
};

function formatMegabytes(bytes: number): string {
  return `${Math.round((bytes / (1024 * 1024)) * 10) / 10} MB`;
}

export function ProfilePictureCard({
  name,
  email,
  role,
  initialImage,
  maxBytes,
}: Props) {
  const router = useRouter();
  const { showToast } = useToast();
  const [image, setImage] = useState<string | null>(safeAvatarImage(initialImage));
  const [preview, setPreview] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const requestRef = useRef<XMLHttpRequest | null>(null);
  const previewRef = useRef<string | null>(null);
  const progressTimerRef = useRef<number | null>(null);
  const progressDoneTimerRef = useRef<number | null>(null);
  const progressTargetRef = useRef(0);

  useEffect(() => {
    setImage(safeAvatarImage(initialImage));
  }, [initialImage]);

  useEffect(() => {
    return () => {
      requestRef.current?.abort();
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      if (progressTimerRef.current !== null) window.clearInterval(progressTimerRef.current);
      if (progressDoneTimerRef.current !== null) window.clearTimeout(progressDoneTimerRef.current);
    };
  }, []);

  function clearPreview() {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setPreview(null);
  }

  function clearProgressTimers() {
    if (progressTimerRef.current !== null) {
      window.clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
    if (progressDoneTimerRef.current !== null) {
      window.clearTimeout(progressDoneTimerRef.current);
      progressDoneTimerRef.current = null;
    }
  }

  function startEstimatedProgress() {
    clearProgressTimers();
    progressTargetRef.current = 0;
    setProgress(0);
    progressTimerRef.current = window.setInterval(() => {
      setProgress((current) => {
        if (current === null) return current;
        const target = Math.min(progressTargetRef.current, 100);
        if (current < target) {
          const step = Math.min(12, Math.max(2, Math.ceil((target - current) / 4)));
          return Math.min(target, current + step);
        }
        if (target >= 100) return 100;
        return current < 92 ? Math.min(92, current + 1) : current;
      });
    }, 45);
  }

  function finishProgress() {
    progressTargetRef.current = 100;
    if (progressDoneTimerRef.current !== null) window.clearTimeout(progressDoneTimerRef.current);
    progressDoneTimerRef.current = window.setTimeout(() => {
      clearProgressTimers();
      setProgress(null);
    }, 800);
  }

  function feedback(text: string, isError: boolean) {
    setMessage(text);
    setFailed(isError);
  }

  function upload(file: File) {
    if (!ACCEPTED_TYPES.includes(file.type)) {
      clearPreview();
      feedback("Choose a JPEG, PNG or WebP image.", true);
      return;
    }
    if (file.size > maxBytes) {
      clearPreview();
      feedback(`Choose an image up to ${formatMegabytes(maxBytes)}.`, true);
      return;
    }

    clearPreview();
    const objectUrl = URL.createObjectURL(file);
    previewRef.current = objectUrl;
    setPreview(objectUrl);
    setBusy(true);
    startEstimatedProgress();
    feedback("", false);

    const body = new FormData();
    body.set("file", file);
    const xhr = new XMLHttpRequest();
    requestRef.current = xhr;
    xhr.open("POST", "/api/account/avatar");
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      const transferred = Math.min(99, Math.round((event.loaded / event.total) * 100));
      progressTargetRef.current = Math.max(progressTargetRef.current, transferred);
    };
    xhr.onerror = () => {
      requestRef.current = null;
      clearProgressTimers();
      setBusy(false);
      setProgress(null);
      clearPreview();
      feedback("The profile picture could not be uploaded.", true);
    };
    xhr.onabort = () => {
      requestRef.current = null;
      clearProgressTimers();
      setBusy(false);
      setProgress(null);
      clearPreview();
    };
    xhr.onload = () => {
      requestRef.current = null;
      setBusy(false);
      let result: UploadResponse | null = null;
      try {
        result = JSON.parse(xhr.responseText) as UploadResponse;
      } catch {
        result = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && result?.ok && result.asset?.src) {
        finishProgress();
        setImage(result.asset.src);
        clearPreview();
        feedback("Profile picture updated.", false);
        showToast({ title: "Profile picture updated", variant: "success" });
        router.refresh();
        return;
      }
      clearProgressTimers();
      setProgress(null);
      clearPreview();
      const message = result?.message || "The profile picture could not be uploaded.";
      feedback(message, true);
      showToast({ title: "Profile picture could not be uploaded", description: message, variant: "error" });
    };
    xhr.send(body);
  }

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) upload(file);
  }

  async function remove() {
    requestRef.current?.abort();
    clearProgressTimers();
    setBusy(true);
    setProgress(null);
    feedback("", false);
    try {
      const response = await fetch("/api/account/avatar", { method: "DELETE" });
      const result = (await response.json().catch(() => null)) as UploadResponse | null;
      if (!response.ok || !result?.ok) {
        throw new Error(result?.message || "The profile picture could not be removed.");
      }
      clearPreview();
      setImage(null);
      feedback("Profile picture removed. The default avatar is now shown.", false);
      showToast({ title: "Profile picture removed", description: "Your default avatar is now shown.", variant: "success" });
      router.refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "The profile picture could not be removed.";
      feedback(message, true);
      showToast({ title: "Profile picture could not be removed", description: message, variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  const displayImage = preview ?? safeAvatarImage(image);
  const uploadLabel = busy
    ? progress !== null
      ? "Uploading…"
      : "Removing…"
    : displayImage
      ? "Change photo"
      : "Upload photo";

  return (
    <section className="profile-picture-card people-card" aria-labelledby="profile-picture-title">
      <div className="profile-picture-card__identity">
        <span className="profile-picture-card__avatar">
          {displayImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={displayImage} alt={`${name} profile picture`} />
          ) : (
            <span aria-hidden="true">{avatarInitials(name)}</span>
          )}
        </span>
        <div>
          <h2 id="profile-picture-title">Profile picture</h2>
          <p>
            {name} · {role}
          </p>
          <p>{email}</p>
        </div>
      </div>

      <div className="profile-picture-card__controls">
        <div className="profile-picture-card__actions">
          {/* design-audit:allow a file input cannot be a <Button>, so this label carries the .btn chrome and the focus ring */}
          <label
            className={`btn btn--secondary profile-picture-card__file${busy ? " is-busy" : ""}`}
          >
            <input
              type="file"
              className="profile-picture-card__file-input"
              accept={ACCEPTED_TYPES.join(",")}
              disabled={busy}
              onChange={handleFile}
            />
            {busy ? (
              <SpinnerIcon size="control" className="spin" aria-hidden="true" />
            ) : (
              <ImageIcon size="control" />
            )}
            {uploadLabel}
          </label>
          {displayImage ? (
            <Button variant="secondary" disabled={busy} onClick={() => void remove()}>
              Remove photo
            </Button>
          ) : null}
        </div>
        {preview ? (
          <figure className="profile-picture-card__preview">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="Preview of the profile picture you are uploading" />
            <figcaption>
              {progress !== null ? `Uploading… ${progress}%` : "Preview of your new picture"}
            </figcaption>
          </figure>
        ) : null}
        {progress !== null ? (
          <div className="profile-picture-card__progress">
            <progress max={100} value={progress} aria-label="Profile picture upload progress" />
            <span>{progress}%</span>
          </div>
        ) : null}
        <small>
          JPEG, PNG or WebP up to {formatMegabytes(maxBytes)}. A local preview appears while
          uploading.
        </small>
        {message ? <Feedback tone={failed ? "error" : "info"}>{message}</Feedback> : null}
      </div>
    </section>
  );
}
