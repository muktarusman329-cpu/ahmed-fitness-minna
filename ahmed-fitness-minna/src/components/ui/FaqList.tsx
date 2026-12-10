import { ChevronDownIcon } from "@/components/ui/Icons";
import type { GymConfig } from "@/config/schema";
import { FaqSearchable } from "@/components/ui/FaqSearchable";

export function FaqList({ faqs }: { faqs: GymConfig["faqs"] }) {
  if (faqs.length === 0) return null;

  return (
    <div className="faq-list">
      {faqs.map((faq) => (
        <details key={faq.question} className="faq-item">
          <summary>
            <span>{faq.question}</span>
            <ChevronDownIcon size="nav" aria-hidden="true" className="faq-item__icon" />
          </summary>
          <p>{faq.answer}</p>
        </details>
      ))}
    </div>
  );
}

export { FaqSearchable };
