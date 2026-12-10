"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { SearchIcon, XIcon } from "@/components/ui/Icons";
import { Button } from "@/components/ui/Button";

export type SearchDestination = {
  href: string;
  label: string;
  group: string;
};

type MemberResult = {
  userId: string;
  fullName: string;
  memberNumber: string | null;
  membershipStatus: string;
  accountStatus: string;
};

type SearchOption =
  | { kind: "page"; href: string; label: string; detail: string }
  | { kind: "member"; href: string; label: string; detail: string };

const STATUS_LABELS: Record<string, string> = {
  active: "Active membership",
  pending: "Pending membership",
  expired: "Expired membership",
  suspended: "Suspended membership",
  cancelled: "Cancelled membership",
  failed: "Failed payment",
  none: "No membership",
};

export function GlobalSearch({
  destinations,
  canSearchMembers,
}: {
  destinations: SearchDestination[];
  canSearchMembers: boolean;
}) {
  const router = useRouter();
  const listId = useId().replaceAll(":", "");
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [members, setMembers] = useState<MemberResult[]>([]);
  const [memberState, setMemberState] = useState<"idle" | "loading" | "error">("idle");
  const [activeIndex, setActiveIndex] = useState(0);
  const [shortcut, setShortcut] = useState("/");

  const trimmedQuery = query.trim();
  const normalizedQuery = trimmedQuery.toLowerCase();
  const pageResults = (normalizedQuery
    ? destinations.filter((destination) =>
        `${destination.label} ${destination.group}`.toLowerCase().includes(normalizedQuery),
      )
    : destinations
  ).slice(0, 5);
  const memberResults = normalizedQuery.length >= 2 ? members : [];

  const options: SearchOption[] = [
    ...pageResults.map<SearchOption>((destination) => ({
      kind: "page",
      href: destination.href,
      label: destination.label,
      detail: destination.group,
    })),
    ...memberResults.map<SearchOption>((member) => ({
      kind: "member",
      href: `/admin/members/${member.userId}`,
      label: member.fullName,
      detail: [member.memberNumber, STATUS_LABELS[member.membershipStatus] ?? member.membershipStatus]
        .filter(Boolean)
        .join(" · "),
    })),
  ];

  useEffect(() => {
    if (typeof navigator !== "undefined" && /mac/i.test(navigator.platform)) {
      setShortcut("⌘K");
    }
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const isShortcut = event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey);
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable === true;
      const isSlash = event.key === "/" && !isTyping;
      if (!isShortcut && !isSlash) return;
      event.preventDefault();
      setOpen(true);
      inputRef.current?.focus();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, []);

  useEffect(() => {
    if (!canSearchMembers || trimmedQuery.length < 2) {
      setMembers([]);
      setMemberState("idle");
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setMemberState("loading");
      try {
        const response = await fetch(
          `/api/admin/members?q=${encodeURIComponent(trimmedQuery)}&pageSize=5&status=all`,
          { signal: controller.signal, headers: { Accept: "application/json" } },
        );
        if (!response.ok) throw new Error("Member search failed.");
        const payload = (await response.json()) as { members?: MemberResult[] };
        setMembers(payload.members ?? []);
        setMemberState("idle");
      } catch {
        if (controller.signal.aborted) return;
        setMembers([]);
        setMemberState("error");
      }
    }, 250);

    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [canSearchMembers, trimmedQuery]);

  useEffect(() => {
    setActiveIndex(0);
  }, [trimmedQuery, options.length]);

  function go(href: string) {
    setOpen(false);
    setQuery("");
    inputRef.current?.blur();
    router.push(href);
  }

  function handleInputKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (options.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => (index + 1) % options.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + options.length) % options.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const option = options[activeIndex];
      if (option) go(option.href);
    }
  }

  const showPanel = open;
  const hasResults = options.length > 0;

  return (
    <div className="admin-search" ref={wrapperRef}>
      <div className={`admin-search__field${open ? " is-open" : ""}`}>
        <SearchIcon className="admin-search__icon" size="control" aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          placeholder="Search dashboard, members…"
          aria-label="Search the admin workspace"
          role="combobox"
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            showPanel && hasResults ? `${listId}-option-${activeIndex}` : undefined
          }
          autoComplete="off"
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleInputKeyDown}
        />
        {query ? (
          <Button
            variant="ghost"
            className="admin-search__clear"
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
          >
            <XIcon size="caption" />
          </Button>
        ) : (
          <kbd className="admin-search__shortcut" aria-hidden="true">{shortcut}</kbd>
        )}
      </div>

      {showPanel ? (
        <div className="admin-search__panel">
          {hasResults ? (
            <ul role="listbox" id={listId} aria-label="Search results">
              {options.map((option, index) => (
                <li
                  key={`${option.kind}-${option.href}`}
                  id={`${listId}-option-${index}`}
                  role="option"
                  aria-selected={index === activeIndex}
                >
                  <button
                    type="button"
                    tabIndex={-1}
                    className={`admin-search__option${index === activeIndex ? " is-active" : ""}`}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => go(option.href)}
                  >
                    <span className="admin-search__option-mark" aria-hidden="true">
                      {option.kind === "member" ? option.label.charAt(0).toUpperCase() : "→"}
                    </span>
                    <span className="admin-search__option-copy">
                      <strong>{option.label}</strong>
                      <small>{option.detail}</small>
                    </span>
                    <span className="admin-search__option-kind">
                      {option.kind === "member" ? "Member" : "Page"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="admin-search__empty">
              {trimmedQuery
                ? "No matching pages or members."
                : "Start typing to search the workspace."}
            </p>
          )}
          <p className="admin-search__status" aria-live="polite">
            {memberState === "loading"
              ? "Searching member records…"
              : memberState === "error"
                ? "Member records are temporarily unavailable."
                : ""}
          </p>
        </div>
      ) : null}
    </div>
  );
}
