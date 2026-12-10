import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { buttonClasses } from "@/components/ui/button-classes";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Field, fieldDescribedBy, fieldIds } from "@/components/ui/Field";
import { TextInput } from "@/components/ui/TextInput";
import { Textarea } from "@/components/ui/Textarea";
import { Select } from "@/components/ui/Select";
import { Tabs, nextTabStop, type TabItem } from "@/components/ui/Tabs";
import { EmptyState } from "@/components/ui/EmptyState";
import { Feedback } from "@/components/ui/Feedback";
import { Badge } from "@/components/ui/Badge";
import { Table, Th } from "@/components/ui/Table";
import { UserAvatar } from "@/components/ui/UserAvatar";

function render(element: ReactElement): string {
  return renderToStaticMarkup(element);
}

describe("buttonClasses", () => {
  it("always emits the base class and the variant class", () => {
    expect(buttonClasses({})).toBe("btn btn--primary");
    expect(buttonClasses({ variant: "danger", size: "compact" })).toBe("btn btn--danger btn--compact");
  });

  it("adds the full-width hook and keeps surface classes last", () => {
    expect(buttonClasses({ variant: "ghost", fullWidth: true, className: "auth-submit" })).toBe(
      "btn btn--ghost btn--full auth-submit",
    );
  });

  it("omits a size modifier for the default size", () => {
    expect(buttonClasses({ size: "default" })).toBe("btn btn--primary");
    expect(buttonClasses({ size: "icon" })).toBe("btn btn--primary btn--icon");
  });
});

describe("Button", () => {
  it("keeps an explicit type and defaults to a non-submitting button", () => {
    expect(render(<Button>Save</Button>)).toContain('type="button"');
    expect(render(<Button type="submit">Save</Button>)).toContain('type="submit"');
  });

  it("disables and marks the control busy while loading without dropping content", () => {
    const html = render(<Button loading>Sending</Button>);
    expect(html).toContain("disabled");
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("Sending");
    expect(html).toContain('class="spin"');
  });

  it("places icon slots around the label", () => {
    const html = render(
      <Button icon={<span className="lead" />} iconRight={<span className="trail" />}>
        Label
      </Button>,
    );
    expect(html).toMatch(/<span class="lead"><\/span>Label<span class="trail"><\/span>/);
  });

  it("stays busy and disabled when loading is combined with disabled", () => {
    const html = render(
      <Button loading disabled aria-label="Previous">
        <span className="lead" />
      </Button>,
    );
    expect(html).toContain("disabled");
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('aria-label="Previous"');
  });

  it("names an icon-only control through the caller-supplied aria-label", () => {
    const html = render(
      <Button size="icon" aria-label="Close">
        <span className="glyph" />
      </Button>,
    );
    expect(html).toContain('aria-label="Close"');
    expect(html).toContain("btn--icon");
  });
});

describe("ButtonLink", () => {
  it("renders a real anchor with the shared button classes", () => {
    const html = render(
      <ButtonLink href="/join" variant="secondary">
        Join
      </ButtonLink>,
    );
    expect(html).toContain("<a ");
    expect(html).toContain('href="/join"');
    expect(html).toContain("btn btn--secondary");
  });

  it("secures external links that open a new tab", () => {
    const html = render(
      <ButtonLink href="https://wa.me/2340000000000" newTab>
        WhatsApp
      </ButtonLink>,
    );
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });
});

describe("field id wiring", () => {
  it("derives hint and error ids from the control id", () => {
    expect(fieldIds("email")).toEqual({ hintId: "email-hint", errorId: "email-error" });
  });

  it("only announces descriptions that exist, keeping caller ids last", () => {
    expect(fieldDescribedBy("email", {})).toBeUndefined();
    expect(fieldDescribedBy("email", { hint: "Used for receipts", error: "" })).toBe("email-hint");
    expect(fieldDescribedBy("email", { error: "Required", describedBy: "policy" })).toBe("email-error policy");
    expect(fieldDescribedBy("email", { error: "Required", describedBy: "email-error" })).toBe("email-error");
  });

  it("binds label, error and describedby onto the control", () => {
    const html = render(
      <Field id="member-name" label="Full name" error="Enter a name" required>
        <TextInput id="member-name" name="name" error="Enter a name" />
      </Field>,
    );
    expect(html).toContain('for="member-name"');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('aria-describedby="member-name-error"');
    expect(html).toContain('id="member-name-error"');
    expect(html).toContain('role="alert"');
    expect(html).toContain('class="ui-control"');
  });

  it("reaches a control that was not wired itself and leaves wrappers alone", () => {
    const unwired = render(
      <Field id="gallery-error" label="With error" hint="Country code included" error="Enter a phone number">
        <TextInput id="gallery-error" defaultValue="+234" />
      </Field>,
    );
    expect(unwired).toContain('aria-invalid="true"');
    expect(unwired).toContain('aria-describedby="gallery-error-hint gallery-error-error"');

    const already = render(
      <Field id="plan" label="Plan" error="Pick a plan">
        <Select id="plan" error="Pick a plan" describedBy="plan-policy">
          <option value="a">A</option>
        </Select>
      </Field>,
    );
    expect(already).toContain('aria-describedby="plan-error plan-policy"');

    const wrapper = render(
      <Field id="search" label="Search" error="Too short">
        <div className="input-suffix">
          <TextInput id="search" />
        </div>
      </Field>,
    );
    expect(wrapper).toContain('<div class="input-suffix">');
    expect(wrapper).not.toContain('aria-describedby="search-error"');

    const clean = render(
      <Field id="nickname" label="Nickname">
        <TextInput id="nickname" />
      </Field>,
    );
    expect(clean).not.toContain("aria-invalid");
    expect(clean).not.toContain("aria-describedby");
  });

  it("renders the message a control declares on its own", () => {
    const html = render(
      <Field id="lead-phone" label="Phone number">
        <TextInput id="lead-phone" name="phone" error="Enter a number we can reach." />
      </Field>,
    );
    expect(html).toContain('aria-describedby="lead-phone-error"');
    expect(html).toContain('class="field-error" id="lead-phone-error" role="alert"');
    expect(html).toContain("Enter a number we can reach.");
    expect(html.match(/lead-phone-error/g)).toHaveLength(2);

    const hinted = render(
      <Field id="lead-email" label="Email">
        <TextInput id="lead-email" type="email" hint="Only for the receipt." />
      </Field>,
    );
    expect(hinted).toContain('class="field-hint" id="lead-email-hint"');
    expect(hinted.match(/lead-email-hint/g)).toHaveLength(2);
  });

  it("keeps one node when both sides name the message and lets Field win", () => {
    const html = render(
      <Field id="lead-name" label="Full name" error="We need your name." hint="As on your ID">
        <TextInput id="lead-name" error="Required" hint="Legal name" />
      </Field>,
    );
    expect(html).toContain("We need your name.");
    expect(html).toContain("As on your ID");
    expect(html).not.toContain("Legal name");
    expect(html).not.toContain("Required");
    expect(html.match(/id="lead-name-error"/g)).toHaveLength(1);
    expect(html.match(/id="lead-name-hint"/g)).toHaveLength(1);
  });

  it("hoists a message from a control that sits inside a wrapper", () => {
    const html = render(
      <Field id="pin" label="PIN">
        <div className="input-suffix">
          <TextInput id="pin" error="Four digits only." />
        </div>
      </Field>,
    );
    expect(html).toContain('aria-describedby="pin-error"');
    expect(html).toContain('id="pin-error"');
  });

  it("reaches controls grouped in arrays and fragments", () => {
    const arrayed = render(
      <Field id="phone" label="Phone" error="Enter a full number">
        {[<TextInput key="cc" id="other" defaultValue="+234" />, <TextInput key="num" id="phone" />]}
      </Field>,
    );
    expect(arrayed).toContain('aria-describedby="phone-error"');

    const fragment = render(
      <Field id="city" label="City" hint="As written on your ID">
        <>
          <TextInput id="city" />
        </>
      </Field>,
    );
    expect(fragment).toContain('aria-describedby="city-hint"');
  });

  it("exposes required fields to assistive tech without overriding explicit wiring", () => {
    const marked = render(
      <Field id="pin" label="PIN" required hint="Four digits">
        <TextInput id="pin" type="password" />
      </Field>,
    );
    expect(marked).toContain('aria-required="true"');
    expect(marked).toContain('aria-describedby="pin-hint"');

    const opted = render(
      <Field id="nick" label="Nickname" required>
        <TextInput id="nick" required />
      </Field>,
    );
    expect(opted).not.toContain("aria-required");

    const plain = render(
      <Field id="bio" label="Bio" optional>
        <TextInput id="bio" />
      </Field>,
    );
    expect(plain).not.toContain("aria-required");
    expect(plain).toContain('class="field-optional"');
  });

  it("keeps native attributes and an explicit role on the control", () => {
    const html = render(
      <TextInput id="faq-search" role="search" name="q" defaultValue="gym" maxLength={80} />,
    );
    expect(html).toContain('role="search"');
    expect(html).toContain('name="q"');
    expect(html).toContain('value="gym"');
    expect(html).toContain('maxLength="80"');
    expect(html).toContain('class="ui-control"');
  });

  it("marks optional fields and forwards the right element per control", () => {
    const html = render(
      <>
        <Textarea id="notes" name="notes" />
        <Select id="plan" name="plan">
          <option value="a">A</option>
        </Select>
        <Field id="notes" label="Notes" optional>
          {null}
        </Field>
      </>,
    );
    expect(html).toContain("<textarea");
    expect(html).toContain("<select");
    expect(html).toContain('class="field-optional"');
  });
});

describe("Tabs", () => {
  const tabs: TabItem[] = [
    { id: "one", label: "One", content: "First panel" },
    { id: "two", label: "Two", content: "Second panel" },
    { id: "three", label: "Three", content: "Third panel", disabled: true },
  ];

  function tabMarkup(overrides: Partial<{ [key: string]: unknown }> = {}) {
    return render(
      <Tabs
        tabs={tabs}
        value="two"
        onChange={() => undefined}
        ariaLabel="Example"
        idPrefix="demo"
        {...overrides}
      />,
    );
  }

  it("exposes the tabs pattern with a single tab stop", () => {
    const html = tabMarkup();
    expect(html).toContain('role="tablist"');
    expect(html).toContain('aria-label="Example"');
    expect(html).toContain('aria-controls="demo-panel-two"');
    // The other triggers have no panel in the document, so they must not point at one.
    expect(html.match(/aria-controls=/g)).toHaveLength(1);
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain('role="tabpanel"');
    expect(html).toContain('aria-labelledby="demo-tab-two"');
    expect(html).toContain("Second panel");
    expect(html.match(/role="tabpanel"/g)).toHaveLength(1);
  });

  it("marks disabled triggers without dropping them", () => {
    expect(tabMarkup().split('id="demo-tab-three"')[1]).toContain("disabled");
  });

  it("lets a surface replace the tablist, trigger and active classes", () => {
    const html = tabMarkup({
      tabsClassName: "cms-tabs",
      tabClassName: "cms-tab",
      activeClassName: "is-active",
      panelClassName: "cms-panel",
    });
    expect(html).toContain('class="cms-tabs"');
    expect(html).toContain('class="cms-tab"');
    expect(html).toContain('class="cms-tab is-active"');
    expect(html).toContain('class="tabpanel cms-panel"');
    expect(html).not.toContain('"tab tab--active"');
  });

  it("renders without a wrapper element when no class is given", () => {
    expect(tabMarkup().startsWith('<div class="tabs"')).toBe(true);
    expect(tabMarkup({ className: "schedule-compact" }).startsWith('<div class="schedule-compact">')).toBe(true);
  });

  it("resolves arrow stops that skip disabled tabs in both directions", () => {
    const middleDisabled = [
      { disabled: false },
      { disabled: true },
      { disabled: false },
      { disabled: false },
    ];
    // Regression: ArrowLeft from index 2 used to bounce back onto the current tab and trap focus.
    expect(nextTabStop(middleDisabled, 2, "ArrowLeft")).toBe(0);
    expect(nextTabStop(middleDisabled, 0, "ArrowRight")).toBe(2);
    expect(nextTabStop(middleDisabled, 3, "ArrowRight")).toBe(0);
    expect(nextTabStop(middleDisabled, 0, "ArrowLeft")).toBe(3);

    const trailingDisabled = [
      { disabled: false },
      { disabled: false },
      { disabled: true },
    ];
    expect(nextTabStop(trailingDisabled, 1, "End")).toBe(1);
    expect(nextTabStop(trailingDisabled, 1, "ArrowRight")).toBe(0);

    const leadingDisabled = [
      { disabled: true },
      { disabled: false },
    ];
    expect(nextTabStop(leadingDisabled, 1, "Home")).toBe(1);
    expect(nextTabStop([{ disabled: true }], 0, "Home")).toBeNull();
  });
});

describe("EmptyState", () => {
  it("emits a heading, body and action slot", () => {
    const html = render(
      <EmptyState
        title="Nothing here"
        body="Add an item to begin."
        action={<Button>Add</Button>}
        headingLevel={3}
      />,
    );
    expect(html).toContain("<h3");
    expect(html).toContain("empty-state__title");
    expect(html).toContain("empty-state__body");
    expect(html).toContain("empty-state__action");
  });

  it("maps variant, size, tone and alignment onto documented modifiers", () => {
    const html = render(
      <EmptyState title="Unavailable" variant="inset" size="compact" tone="warning" align="center" />,
    );
    expect(html).toContain(
      'class="empty-state empty-state--compact empty-state--warning empty-state--inset empty-state--center"',
    );
  });

  it("hides decorative icons from assistive technology", () => {
    const html = render(<EmptyState title="Quiet" icon={<svg />} />);
    expect(html).toContain('class="empty-state__icon" aria-hidden="true"');
  });
});

describe("Feedback", () => {
  it("announces errors immediately and other tones politely", () => {
    const error = render(<Feedback tone="error">Failed</Feedback>);
    const success = render(<Feedback tone="success">Saved</Feedback>);
    expect(error).toContain('role="alert"');
    expect(success).toContain('role="status"');
    // A live politeness attribute on top of the role makes screen readers announce twice.
    expect(error).not.toContain("aria-live");
    expect(success).not.toContain("aria-live");
    expect(error).toContain("Failed");
  });

  it("keeps tone and surface classes together", () => {
    const html = render(
      <Feedback tone="warning" className="auth-feedback">
        Check this
      </Feedback>,
    );
    expect(html).toContain('class="feedback feedback--warning auth-feedback"');
    expect(html).toContain("feedback__icon");
  });

  it("can drop the icon where surrounding text already carries the meaning", () => {
    expect(render(<Feedback icon={false}>Note</Feedback>)).not.toContain("feedback__icon");
  });
});

describe("Badge", () => {
  it("defaults to the primary tone and supports status aliases", () => {
    expect(render(<Badge>Draft</Badge>)).toContain('class="badge badge--primary"');
    expect(render(<Badge tone="suspended">Suspended</Badge>)).toContain("badge--suspended");
  });
});

describe("Table", () => {
  it("wraps the table in a labelled scroll region", () => {
    const html = render(
      <Table label="Members table" variant="member">
        {null}
      </Table>,
    );
    expect(html).toContain('class="member-portal-table-wrap" role="region" aria-label="Members table" tabindex="0"');
    expect(html).toContain('<table class="member-portal-table">');
  });

  it("sorts columns through aria-sort and a toggle button", () => {
    const html = render(
      <thead>
        <Th sort={{ direction: "descending", onToggle: () => undefined }}>Name</Th>
      </thead>,
    );
    expect(html).toContain('aria-sort="descending"');
    expect(html).toContain("<button");
    // The cue is the shared ArrowDown glyph from ui/Icons, decorative so the header keeps
    // its text name — never a typographic character sized by the font.
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('d="M12 5v14"');
  });

  it("shows a neutral cue before the first sort click", () => {
    const html = render(
      <thead>
        <Th sort={{ direction: null, onToggle: () => undefined }}>Joined</Th>
      </thead>,
    );
    expect(html).toContain('aria-sort="none"');
    // Double-headed ArrowUpDown, not one of the directional arrows.
    expect(html).toContain('d="M17 20V4"');
    expect(html).not.toContain('d="M12 19V5"');
  });

  it("leaves unordered headers as plain text", () => {
    const html = render(
      <thead>
        <Th>Message</Th>
      </thead>,
    );
    expect(html).toBe('<thead><th scope="col">Message</th></thead>');
  });
});

describe("UserAvatar", () => {
  it("falls back to initials and exposes the size modifier", () => {
    const html = render(<UserAvatar name="Amina Bello" size="lg" />);
    expect(html).toContain('class="user-avatar user-avatar--lg"');
    expect(html).toContain("AB");
    expect(html).toContain('aria-hidden="true"');
  });

  it("ignores image paths that cannot be rendered", () => {
    expect(render(<UserAvatar name="Sam" image="javascript:alert(1)" />)).not.toContain("<img");
  });
});
