"use client";

import { useState } from "react";

export function FooterNewsletter() {
  const [status, setStatus] = useState<"idle" | "success">("idle");

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setStatus("success");
    setTimeout(() => setStatus("idle"), 6000);
  };

  return (
    <form className="footer-newsletter" onSubmit={handleSubmit}>
      <label className="sr-only" htmlFor="footer-email">
        Email address
      </label>
      <div className="footer-newsletter__row">
        <input
          id="footer-email"
          type="email"
          placeholder="Enter your email"
          required
          className="footer-newsletter__input"
          disabled={status === "success"}
        />
        <button type="submit" className="footer-newsletter__button">
          Subscribe
        </button>
      </div>
      {status === "success" ? (
        <p className="footer-newsletter__confirmation" role="status">
          Thanks — we’ll be in touch.
        </p>
      ) : null}
    </form>
  );
}
