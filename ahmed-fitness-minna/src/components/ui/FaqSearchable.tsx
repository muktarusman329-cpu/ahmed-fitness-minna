"use client";

import { useState, useMemo, type ReactNode } from "react";
import { ChevronDownIcon, SearchIcon, XIcon } from "@/components/ui/Icons";
import type { GymConfig } from "@/config/schema";

type FaqItem = {
  id: string;
  question: string;
  answer: string;
  category?: string;
};

type FaqSearchableProps = {
  faqs: GymConfig["faqs"];
  categories?: string[];
  className?: string;
  title?: string;
  description?: string;
};

function extractCategories(faqs: GymConfig["faqs"]): string[] {
  const categories = new Set<string>();
  faqs.forEach((faq) => {
    if (faq.category) categories.add(faq.category);
  });
  return Array.from(categories);
}

function generateId(question: string, index: number): string {
  return question
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") + `-${index}`;
}

export function FaqSearchable({
  faqs,
  categories: providedCategories,
  className = "",
  title = "Frequently Asked Questions",
  description = "Find answers to common questions about AHMED FITNESS.",
}: FaqSearchableProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [openItems, setOpenItems] = useState<Set<string>>(new Set());

  const allCategories = useMemo(
    () => providedCategories ?? extractCategories(faqs),
    [faqs, providedCategories]
  );

  const faqsWithMeta = useMemo(
    () =>
      faqs.map((faq, index) => ({
        ...faq,
        id: faq.id ?? generateId(faq.question, index),
        category: faq.category ?? "General",
      })),
    [faqs]
  );

  const filteredFaqs = useMemo(() => {
    return faqsWithMeta.filter((faq) => {
      const matchesSearch =
        searchQuery === "" ||
        faq.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
        faq.answer.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory =
        selectedCategory === "all" || faq.category === selectedCategory;
      return matchesSearch && matchesCategory;
    });
  }, [faqsWithMeta, searchQuery, selectedCategory]);

  const toggleItem = (id: string) => {
    setOpenItems((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const clearSearch = () => setSearchQuery("");

  if (faqs.length === 0) return null;

  return (
    <section className={`faq-searchable ${className}`} aria-labelledby="faq-title">
      <header className="faq-searchable__header">
        <h2 id="faq-title" className="faq-searchable__title">
          {title}
        </h2>
        <p className="faq-searchable__description">{description}</p>
      </header>

      <div className="faq-searchable__controls">
        <div className="faq-searchable__search">
          <label htmlFor="faq-search" className="sr-only">
            Search questions
          </label>
          <SearchIcon size={20} aria-hidden="true" className="faq-searchable__search-icon" />
          <input
            id="faq-search"
            type="search"
            className="faq-searchable__search-input"
            placeholder="Search questions…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && clearSearch()}
          />
          {searchQuery && (
            <button
              type="button"
              className="faq-searchable__clear"
              onClick={clearSearch}
              aria-label="Clear search"
            >
              <XIcon size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        {allCategories.length > 0 && (
          <div className="faq-searchable__categories" role="tablist" aria-label="FAQ categories">
            <button
              role="tab"
              aria-selected={selectedCategory === "all"}
              className={`faq-searchable__category-btn ${selectedCategory === "all" ? "is-active" : ""}`}
              onClick={() => setSelectedCategory("all")}
            >
              All
            </button>
            {allCategories.map((cat) => (
              <button
                key={cat}
                role="tab"
                aria-selected={selectedCategory === cat}
                className={`faq-searchable__category-btn ${selectedCategory === cat ? "is-active" : ""}`}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="faq-searchable__results" role="list" aria-label="FAQ results">
        {filteredFaqs.length === 0 ? (
          <div className="faq-searchable__empty">
            <InfoIcon size={48} aria-hidden="true" />
            <p>
              {searchQuery || selectedCategory !== "all"
                ? "No matching questions found. Try adjusting your search or filter."
                : "No questions available at this time."}
            </p>
          </div>
        ) : (
          filteredFaqs.map((faq) => (
            <details
              key={faq.id}
              className="faq-searchable__item"
              open={openItems.has(faq.id)}
              onToggle={() => toggleItem(faq.id)}
            >
              <summary className="faq-searchable__summary">
                <span className="faq-searchable__question">{faq.question}</span>
                <ChevronDownIcon
                  size={20}
                  aria-hidden="true"
                  className={`faq-searchable__icon ${openItems.has(faq.id) ? "is-open" : ""}`}
                />
              </summary>
              <div className="faq-searchable__answer">
                <p>{faq.answer}</p>
              </div>
            </details>
          ))
        )}
      </div>

      <p className="faq-searchable__count" aria-live="polite">
        Showing {filteredFaqs.length} of {faqsWithMeta.length} question{faqsWithMeta.length !== 1 ? "s" : ""}
      </p>
    </section>
  );
}

function InfoIcon({ size = 24, ...props }: { size?: number } & React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </svg>
  );
}