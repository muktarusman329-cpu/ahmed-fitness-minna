"use client";

import { useId, useState, useMemo } from "react";
import { ChevronDownIcon, InfoIcon, SearchIcon, XIcon } from "@/components/ui/Icons";
import { Tabs, type TabItem } from "@/components/ui/Tabs";
import { TextInput } from "@/components/ui/TextInput";
import type { GymConfig } from "@/config/schema";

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
  description = "Find answers to common questions about LAMAR FITNESS.",
}: FaqSearchableProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [openItems, setOpenItems] = useState<Set<string>>(new Set());
  const uid = useId();

  const allCategories = useMemo(
    () => providedCategories ?? extractCategories(faqs),
    [faqs, providedCategories]
  );

  const faqsWithMeta = useMemo(
    () =>
      faqs.map((faq, index) => ({
        ...faq,
        id: generateId(faq.question, index),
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

  const answers = (
    <ul className="faq-searchable__results" aria-label="FAQ results">
      {filteredFaqs.length === 0 ? (
        <li className="faq-searchable__empty">
          <InfoIcon size="hero" />
          <p>
            {searchQuery || selectedCategory !== "all"
              ? "No matching questions found. Try adjusting your search or filter."
              : "No questions available at this time."}
          </p>
        </li>
      ) : (
        filteredFaqs.map((faq) => (
          <li className="faq-searchable__result" key={faq.id}>
            <details
              className="faq-searchable__item"
              open={openItems.has(faq.id)}
              onToggle={() => toggleItem(faq.id)}
            >
              <summary className="faq-searchable__summary">
                <span className="faq-searchable__question">{faq.question}</span>
                <ChevronDownIcon
                  size="nav"
                  aria-hidden="true"
                  className={`faq-searchable__icon ${openItems.has(faq.id) ? "is-open" : ""}`}
                />
              </summary>
              <div className="faq-searchable__answer">
                <p>{faq.answer}</p>
              </div>
            </details>
          </li>
        ))
      )}
    </ul>
  );

  const categoryTabs: TabItem[] = [
    { id: "all", label: "All", content: answers },
    ...allCategories.map((category) => ({
      id: category,
      label: category,
      content: answers,
    })),
  ];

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
          <SearchIcon size="nav" aria-hidden="true" className="faq-searchable__search-icon" />
          <TextInput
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
              <XIcon size="caption" aria-hidden="true" />
            </button>
          )}
        </div>
        {allCategories.length > 0 ? (
          <Tabs
            tabs={categoryTabs}
            value={selectedCategory}
            onChange={setSelectedCategory}
            ariaLabel="FAQ categories"
            idPrefix={uid}
            tabsClassName="faq-searchable__categories"
            tabClassName="faq-searchable__category-btn"
            activeClassName="is-active"
          />
        ) : null}
      </div>

      {allCategories.length > 0 ? null : answers}

      <p className="faq-searchable__count" aria-live="polite">
        Showing {filteredFaqs.length} of {faqsWithMeta.length} question{faqsWithMeta.length !== 1 ? "s" : ""}
      </p>
    </section>
  );
}
