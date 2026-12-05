"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { avatarInitials, safeAvatarImage } from "@/lib/avatar";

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
  const [image, setImage] = useState<string | null>(safeAvatarImage(initialImage));
  const [preview, setPreview] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const requestRef = useRef<XMLHttpRequest | null>(null);
  const previewRef = useRef<string | null>(null);

  useEffect(() => {
    setImage(safeAvatarImage(initialImage));
  }, [initialImage]);

  useEffect(() => {
    return () => {
      requestRef.current?.abort();
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    };
  }, []);

  function clearPreview() {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setPreview(null);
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
    setProgress(0);
    feedback("", false);

    const body = new FormData();
    body.set("file", file);
    const xhr = new XMLHttpRequest();
    requestRef.current = xhr;
    xhr.open("POST", "/api/account/avatar");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        setProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onerror = () => {
      requestRef.current = null;
      setBusy(false);
      setProgress(null);
      clearPreview();
      feedback("The profile picture could not be uploaded.", true);
    };
    xhr.onabort = () => {
      requestRef.current = null;
      setBusy(false);
      setProgress(null);
      clearPreview();
    };
    xhr.onload = () => {
      requestRef.current = null;
      setBusy(false);
      setProgress(null);
      let result: UploadResponse | null = null;
      try {
        result = JSON.parse(xhr.responseText) as UploadResponse;
      } catch {
        result = null;
      }
      if (xhr.status >= 200 && xhr.status < 300 && result?.ok && result.asset?.src) {
        setImage(result.asset.src);
        clearPreview();
        feedback("Profile picture updated.", false);
        router.refresh();
        return;
      }
      clearPreview();
      feedback(result?.message || "The profile picture could not be uploaded.", true);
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
      router.refresh();
    } catch (error) {
      feedback(
        error instanceof Error ? error.message : "The profile picture could not be removed.",
        true,
      );
    } finally {
      setBusy(false);
    }
  }

  const displayImage = preview ?? safeAvatarImage(image);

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
          <label className="cms-link-button">
            <input
              type="file"
              accept={ACCEPTED_TYPES.join(",")}
              hidden
              disabled={busy}
              onChange={handleFile}
            />
            {busy && progress !== null ? "Uploading…" : displayImage ? "Change picture" : "Upload picture"}
          </label>
          {displayImage ? (
            <button
              className="settings-secondary"
              type="button"
              disabled={busy}
              onClick={() => void remove()}
            >
              Remove picture
            </button>
          ) : null}
        </div>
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
        {message ? (
          <p
            className={
              failed ? "settings-feedback settings-feedback--error" : "settings-feedback"
            }
            role={failed ? "alert" : "status"}
          >
            {message}
          </p>
        ) : null}
      </div>
    </section>
  );
}
