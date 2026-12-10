"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Feedback } from "@/components/ui/Feedback";
import { Field } from "@/components/ui/Field";
import { Section } from "@/components/ui/Section";
import { Select } from "@/components/ui/Select";
import { Table, Th, type SortDirection } from "@/components/ui/Table";
import { Tabs } from "@/components/ui/Tabs";
import { TextInput } from "@/components/ui/TextInput";
import { Textarea } from "@/components/ui/Textarea";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { SmartImage } from "@/components/media/SmartImage";
import {
  SkCard,
  SkField,
  SkLine,
  SkRow,
  SkStack,
  SkTable,
  SkeletonRegion,
} from "@/components/skeletons/primitives";
import { ArrowRightIcon, ChevronLeftIcon, CloseIcon, SearchIcon } from "@/components/ui/Icons";
import { useToast } from "@/components/ui/ToastProvider";

const PANEL_TABS = [
  { id: "overview", label: "Overview", content: <p>First panel.</p> },
  { id: "schedule", label: "Schedule", content: <p>Second panel.</p> },
  { id: "notes", label: "Notes", content: <p>Third panel.</p> },
  { id: "archived", label: "Archived", content: null, disabled: true },
];

const MEMBERS = [
  { name: "Aisha Bello", joined: "2026-11-02", tone: "active" as const, status: "Active" },
  { name: "Yusuf Danjuma", joined: "2026-09-18", tone: "pending" as const, status: "Pending" },
  { name: "Maryam Egwu", joined: "2026-08-04", tone: "expired" as const, status: "Expired" },
];

const SUSPEND_STEPS = [
  "The member keeps their history and payments.",
  "Gate access stops immediately on the next scan.",
  "Reception can reverse the suspension from the same panel.",
];

export function GalleryShowcase() {
  const { showToast } = useToast();
  const [tabValue, setTabValue] = useState(PANEL_TABS[0].id);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [scrollDialogOpen, setScrollDialogOpen] = useState(false);
  const [lockedDialogOpen, setLockedDialogOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sortDirection, setSortDirection] = useState<SortDirection | null>(null);

  const sortedMembers = [...MEMBERS].sort((a, b) =>
    sortDirection === "ascending"
      ? a.joined.localeCompare(b.joined)
      : b.joined.localeCompare(a.joined),
  );

  return (
    <Section>
      <div className="ui-gallery">
        <div className="ui-gallery__block">
          <h2>Button</h2>
          <div className="ui-gallery__row">
            <Button>Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="accent">Accent</Button>
            <Button variant="danger">Danger</Button>
            <Button variant="link">Text link</Button>
          </div>
          <div className="ui-gallery__row">
            <Button size="large">Large</Button>
            <Button>Default</Button>
            <Button size="compact">Compact</Button>
            <Button variant="secondary" size="icon" aria-label="Previous">
              <ChevronLeftIcon size="nav" />
            </Button>
            <Button variant="ghost" size="icon" aria-label="Close">
              <CloseIcon size="nav" />
            </Button>
            <Button icon={<SearchIcon size="caption" />}>With icon</Button>
            <Button iconRight={<ArrowRightIcon size="caption" />}>Trailing icon</Button>
          </div>
          <div className="ui-gallery__row">
            <Button
              loading={loading}
              onClick={() => {
                setLoading(true);
                window.setTimeout(() => setLoading(false), 1600);
              }}
            >
              {loading ? "Saving…" : "Toggle loading"}
            </Button>
            <Button disabled>Disabled</Button>
            <Button variant="secondary" disabled>
              Disabled secondary
            </Button>
            <Button fullWidth>Full width</Button>
          </div>
          <p className="ui-gallery__note">
            <code>loading</code> sets <code>disabled</code> and <code>aria-busy</code> and swaps the
            leading icon for the shared <code>.spin</code> glyph; it never changes the label width.
          </p>
          <div className="ui-gallery__row">
            <ButtonLink href="/join">Link primary</ButtonLink>
            <ButtonLink href="/join" variant="secondary">
              Link secondary
            </ButtonLink>
            <ButtonLink href="https://wa.me/2340000000000" newTab variant="ghost">
              External, new tab
            </ButtonLink>
          </div>
        </div>

        <div className="ui-gallery__block">
          <h2>Field, TextInput, Textarea, Select</h2>
          <div className="ui-gallery__grid">
            <Field id="gallery-default" label="Default" hint="Shown to the user before they type.">
              <TextInput id="gallery-default" placeholder="Aaro Usman" />
            </Field>
            <Field id="gallery-error" label="With error" error="Enter a phone number we can reach.">
              <TextInput id="gallery-error" defaultValue="+234" />
            </Field>
            <Field id="gallery-optional" label="Optional flag" optional>
              <TextInput id="gallery-optional" type="email" placeholder="you@example.com" />
            </Field>
            <Field id="gallery-required" label="Required flag" required>
              <TextInput id="gallery-required" disabled defaultValue="Read only" />
            </Field>
            <Field id="gallery-counter" label="Counter" counter={`${"Lamar".length}/60`} hint="Max 60 characters.">
              <TextInput id="gallery-counter" defaultValue="Lamar" maxLength={60} />
            </Field>
            <Field id="gallery-textarea" label="Textarea" hint="Newlines are preserved.">
              <Textarea id="gallery-textarea" rows={3} defaultValue="Goal: lose 4kg before Ramadan." />
            </Field>
            <Field id="gallery-select" label="Select">
              <Select id="gallery-select" defaultValue="strength">
                <option value="strength">Strength</option>
                <option value="conditioning">Conditioning</option>
              </Select>
            </Field>
            <Field id="gallery-select-error" label="Select with error" error="Choose a plan.">
              <Select id="gallery-select-error" defaultValue="">
                <option value="">Select a plan</option>
                <option value="monthly">Monthly</option>
              </Select>
            </Field>
            <Field id="gallery-hint-error" label="Hint and error together" hint="Include the country code." error="That number is too short.">
              <TextInput id="gallery-hint-error" inputMode="tel" defaultValue="08012" />
            </Field>
            <Field
              id="gallery-described"
              label="Extra described-by"
              hint="The hint and the notice below are both announced."
            >
              <TextInput id="gallery-described" describedBy="gallery-policy-note" />
            </Field>
            <Field id="gallery-disabled-select" label="Disabled select">
              <Select id="gallery-disabled-select" disabled defaultValue="strength">
                <option value="strength">Strength</option>
              </Select>
            </Field>
            <Field id="gallery-disabled-text" label="Disabled textarea">
              <Textarea id="gallery-disabled-text" disabled defaultValue="Locked by reception." />
            </Field>
          </div>
          <p className="ui-gallery__note" id="gallery-policy-note">
            This paragraph is referenced by the “Extra described-by” control through its
            <code>describedBy</code> prop.
          </p>
        </div>

        <div className="ui-gallery__block">
          <h2>Tabs</h2>
          <p className="ui-gallery__note">
            Arrow keys move between tabs, Home and End jump to the ends, and the disabled tab is
            skipped. One <code>role=&quot;tabpanel&quot;</code> is rendered and keeps focus reachable.
          </p>
          <Tabs
            tabs={PANEL_TABS}
            value={tabValue}
            onChange={setTabValue}
            ariaLabel="Gallery panel"
            idPrefix="gallery-tabs"
          />
          <Tabs
            tabs={[
              { id: "today", label: "Today", content: <Feedback tone="info">Today has 12 check-ins.</Feedback> },
              { id: "week", label: "This week", content: <Feedback tone="success">Week is on target.</Feedback> },
              { id: "month", label: "This month", content: <Feedback tone="warning">Two days have no trainer.</Feedback>, className: "training-tab" },
            ]}
            value="today"
            onChange={() => undefined}
            ariaLabel="Read-only range tabs"
            idPrefix="gallery-range"
            tabsClassName="training-tabs"
          />
        </div>

        <div className="ui-gallery__block">
          <h2>Feedback</h2>
          <Feedback tone="success">Saved.</Feedback>
          <Feedback tone="error">We could not reach the server.</Feedback>
          <Feedback tone="warning">This session expires in five minutes.</Feedback>
          <Feedback tone="info">Changes apply to the live site on publish.</Feedback>
          <Feedback tone="error" icon={false}>
            Iconless, for dense toolbars.
          </Feedback>
          <Feedback tone="warning">
            This plan is not published yet.{" "}
            <Button variant="link" onClick={() => undefined}>
              Open plan settings
            </Button>
          </Feedback>
          <Field id="gallery-feedback-link" label="Wired to a Feedback node">
            <TextInput id="gallery-feedback-link" describedBy="gallery-feedback-id" />
          </Field>
          <Feedback tone="error" id="gallery-feedback-id">
            Announced through <code>aria-describedby</code> as well as read in place.
          </Feedback>
        </div>

        <div className="ui-gallery__block">
          <h2>EmptyState</h2>
          <EmptyState
            title="No members yet"
            body="Invited members appear here once they activate their account."
            action={<ButtonLink href="/admin/staff">Invite a member</ButtonLink>}
          />
          <EmptyState
            size="compact"
            headingLevel={3}
            title="No payments match these filters."
            body="Widen the date range or clear the search."
          />
          <EmptyState size="compact" variant="inset" headingLevel={3} title="No leads in this queue." />
          <EmptyState align="center" tone="accent" headingLevel={3} title="No sessions booked today." body="Share the schedule link to take bookings." />
          <EmptyState
            variant="plain"
            size="compact"
            tone="warning"
            headingLevel={4}
            title="Attendance is paused for this day."
            body="The gym closed early, so no records were expected."
          />
          <EmptyState
            headingLevel={3}
            icon={<SearchIcon size="feature" />}
            title="Nothing matches “amara”."
            body="Search covers names, phone numbers and receipt references."
            action={<Button variant="secondary" size="compact">Clear search</Button>}
          />
        </div>

        <div className="ui-gallery__block">
          <h2>Badge</h2>
          <div className="ui-gallery__row">
            <Badge>Primary</Badge>
            <Badge tone="neutral">Neutral</Badge>
            <Badge tone="accent">Accent</Badge>
            <Badge tone="success">Success</Badge>
            <Badge tone="warning">Warning</Badge>
            <Badge tone="danger">Danger</Badge>
            <Badge tone="info">Info</Badge>
            <Badge tone="active">Active</Badge>
            <Badge tone="pending">Pending</Badge>
            <Badge tone="expired">Expired</Badge>
            <Badge tone="suspended">Suspended</Badge>
          </div>
        </div>

        <div className="ui-gallery__block">
          <h2>UserAvatar</h2>
          <div className="ui-gallery__row">
            <UserAvatar size="sm" name="Aisha Bello" />
            <UserAvatar size="md" name="Aisha Bello" />
            <UserAvatar size="lg" name="Aisha Bello" />
            <UserAvatar
              size="lg"
              name="Aisha Bello"
              image="/content/logo-full.png"
              altText="Aisha Bello"
            />
            <UserAvatar size="md" name="  " />
          </div>
          <p className="ui-gallery__note">
            Initials are the fallback; an unknown name renders <code>?</code>. A photo renders only
            when the path is an allowed member-photo reference.
          </p>
        </div>

        <div className="ui-gallery__block">
          <h2>Dialog and Toast</h2>
          <div className="ui-gallery__row">
            <Button onClick={() => setDialogOpen(true)}>Open dialog</Button>
            <Button variant="secondary" onClick={() => setScrollDialogOpen(true)}>
              Long dialog
            </Button>
            <Button variant="secondary" onClick={() => setLockedDialogOpen(true)}>
              No backdrop dismiss
            </Button>
            <Button
              variant="secondary"
              onClick={() => showToast({ title: "Saved", description: "The plan is live.", variant: "success" })}
            >
              Success toast
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                showToast({ title: "Could not save", description: "Check the highlighted fields.", variant: "error" })
              }
            >
              Error toast
            </Button>
            <Button
              variant="secondary"
              onClick={() => showToast({ title: "Draft kept", variant: "warning" })}
            >
              Warning toast
            </Button>
            <Button
              variant="secondary"
              onClick={() => showToast({ title: "Publishing takes a few seconds", variant: "info" })}
            >
              Info toast
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                const body = { title: "Same message", description: "Fires twice.", variant: "success" as const };
                showToast(body);
                showToast(body);
              }}
            >
              Duplicate toast
            </Button>
          </div>
          <p className="ui-gallery__note">
            The region holds at most two toasts and a repeated message is dropped, so the duplicate
            button above shows one toast. Escape closes a dialog and returns focus to its trigger.
          </p>
          <Dialog
            open={dialogOpen}
            onOpenChange={setDialogOpen}
            title="Suspend this membership?"
            description="The member loses gate access immediately. Payments already taken are not refunded."
          >
            <div className="ui-gallery__row">
              <Button variant="danger" onClick={() => setDialogOpen(false)}>
                Suspend
              </Button>
              <Button variant="secondary" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
            </div>
          </Dialog>
          <Dialog
            open={scrollDialogOpen}
            onOpenChange={setScrollDialogOpen}
            title="What suspending a membership changes"
            description="Scroll inside the panel: the dialog never grows past the viewport, so the actions stay reachable on a short screen."
          >
            <ol className="ui-gallery__list">
              {Array.from({ length: 12 }, (_, index) => (
                <li key={index}>{SUSPEND_STEPS[index % SUSPEND_STEPS.length]}</li>
              ))}
            </ol>
            <div className="ui-gallery__row">
              <Button onClick={() => setScrollDialogOpen(false)}>Close</Button>
            </div>
          </Dialog>
          <Dialog
            open={lockedDialogOpen}
            onOpenChange={setLockedDialogOpen}
            title="Confirm before continuing"
            backdropDismiss={false}
          >
            <p className="ui-gallery__note">
              Clicking the backdrop does nothing here; only the buttons close the dialog.
            </p>
            <div className="ui-gallery__row">
              <Button onClick={() => setLockedDialogOpen(false)}>Confirm</Button>
              <Button variant="ghost" onClick={() => setLockedDialogOpen(false)}>
                Cancel
              </Button>
            </div>
          </Dialog>
        </div>

        <div className="ui-gallery__block">
          <h2>Table</h2>
          <Table label="Sample members" variant="admin">
            <thead>
              <tr>
                <Th>Name</Th>
                <Th
                  sort={{
                    direction: sortDirection,
                    onToggle: () =>
                      setSortDirection((current) =>
                        current === "ascending" ? "descending" : "ascending",
                      ),
                  }}
                >
                  Joined
                </Th>
                <Th>Status</Th>
                <Th className="ui-gallery__actions">Actions</Th>
              </tr>
            </thead>
            <tbody>
              {sortedMembers.map((member) => (
                <tr key={member.name}>
                  <td>{member.name}</td>
                  <td>{member.joined}</td>
                  <td>
                    <Badge tone={member.tone}>{member.status}</Badge>
                  </td>
                  <td className="ui-gallery__actions">
                    <Button variant="ghost" size="compact">
                      Open
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
          <p className="ui-gallery__note">
            The Joined header is a real sorter: clicking it flips <code>aria-sort</code> and the row
            order. Wide variants scroll inside a labelled region that a keyboard user can tab to. An
            empty dataset replaces the table with <code>EmptyState</code> instead of adding an empty
            row.
          </p>
          <Table label="Sample reception queue" variant="reception">
            <thead>
              <tr>
                <Th>Member</Th>
                <Th>Checked in</Th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Aisha Bello</td>
                <td>7:04 am</td>
              </tr>
            </tbody>
          </Table>
          <Table label="Sample member history" variant="member">
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Session</Th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>2026-12-02</td>
                <td>Strength Foundations</td>
              </tr>
            </tbody>
          </Table>
        </div>

        <div className="ui-gallery__block">
          <h2>Loading (skeletons)</h2>
          <div className="ui-gallery__grid">
            <SkeletonRegion name="gallery-card" label="Loading a summary card">
              <SkCard>
                <SkStack gap={12}>
                  <SkLine className="sk-line--sm" style={{ width: 96 }} />
                  <SkLine className="sk-line--lg" style={{ width: "70%" }} />
                  <SkRow justify="between">
                    <SkLine style={{ width: "40%" }} />
                    <SkLine style={{ width: "24%" }} />
                  </SkRow>
                </SkStack>
              </SkCard>
            </SkeletonRegion>
            <SkeletonRegion name="gallery-form" label="Loading a form">
              <SkStack gap={14}>
                <SkField />
                <SkField />
              </SkStack>
            </SkeletonRegion>
            <SkeletonRegion name="gallery-table" label="Loading a table">
              <SkTable columns={3} rows={3} />
            </SkeletonRegion>
          </div>
          <p className="ui-gallery__note">
            Each region announces itself once through <code>role=&quot;status&quot;</code> with{" "}
            <code>aria-busy</code>; the shapes are <code>aria-hidden</code>. A loading row inside a
            real table uses the same primitives in its cells.
          </p>
        </div>

        <div className="ui-gallery__block">
          <h2>SmartImage</h2>
          <div className="ui-gallery__grid">
            <SmartImage
              src="/content/logo-full.png"
              alt="LAMAR FITNESS sample site logo"
              width={1916}
              height={474}
              wrapperClassName="ui-gallery__media"
            />
            <SmartImage
              src="/content/this-file-does-not-exist.png"
              alt="Missing gallery image"
              width={1200}
              height={800}
              wrapperClassName="ui-gallery__media"
            />
          </div>
          <p className="ui-gallery__note">
            The wrapper reserves the aspect ratio before the bitmap arrives, so nothing shifts. A
            failed load keeps the accessible name on the fallback instead of dropping the figure.
          </p>
        </div>

        <div className="ui-gallery__block">
          <h2>Focus-visible</h2>
          <p className="ui-gallery__note">
            Press Tab to walk the row. Every control takes the same visible focus ring, and the
            ring is never the only cue for a state.
          </p>
          <div className="ui-gallery__row">
            <Button>Button</Button>
            <Button variant="ghost" size="icon" aria-label="Search">
              <SearchIcon size="control" />
            </Button>
            <ButtonLink href="/join">ButtonLink</ButtonLink>
            <TextInput id="gallery-focus-input" aria-label="Focus demo text input" placeholder="Text input" />
            <Select id="gallery-focus-select" aria-label="Focus demo select" defaultValue="a">
              <option value="a">Option A</option>
              <option value="b">Option B</option>
            </Select>
            {/* The tablist is the third one on the page, so its label keeps the demo nameable. */}
            <Tabs
              tabs={[
                { id: "one", label: "One", content: <p>Panel one.</p> },
                { id: "two", label: "Two", content: <p>Panel two.</p> },
              ]}
              value="one"
              onChange={() => undefined}
              ariaLabel="Focus demo"
              idPrefix="gallery-focus"
            />
          </div>
        </div>
      </div>
    </Section>
  );
}
