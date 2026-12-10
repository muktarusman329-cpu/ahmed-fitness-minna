import { beforeEach, describe, expect, it, vi } from "vitest";
import { getContent } from "@/server/content";
import { makeProgram, makeSiteContent } from "@/test/site-content";
import { renderPage } from "@/test/render-page";
import ProgramPage, { generateMetadata } from "./page";

vi.mock("@/server/content", async () => {
  const actual = await vi.importActual<typeof import("@/server/content")>("@/server/content");
  return { ...actual, getContent: vi.fn() };
});

function withProgram() {
  vi.mocked(getContent).mockResolvedValue(
    makeSiteContent({
      programs: [
        makeProgram("strength-foundations"),
        makeProgram("mobility-recovery", { title: "Sample Mobility Recovery" }),
      ],
      trainers: [
        {
          slug: "ada-demo",
          name: "Sample Ada",
          role: "Head coach",
          bio: "Coaches beginners through the fundamentals.",
          photo: { src: "/demo-assets/trainers/ada.png", alt: "Sample trainer portrait", width: 800, height: 1000 },
          specialties: ["Strength"],
        },
      ],
      schedule: [
        {
          id: "slot-tuesday",
          programSlug: "strength-foundations",
          day: "Tuesday",
          startTime: "18:00",
          durationMinutes: 60,
          trainerSlug: "ada-demo",
          womenOnly: false,
          notes: "",
        },
        {
          id: "slot-monday",
          programSlug: "strength-foundations",
          day: "Monday",
          startTime: "07:00",
          durationMinutes: 60,
          trainerSlug: "ada-demo",
          womenOnly: false,
          notes: "",
        },
        {
          id: "slot-unrelated",
          programSlug: "mobility-recovery",
          day: "Friday",
          startTime: "09:00",
          durationMinutes: 45,
          trainerSlug: "ada-demo",
          womenOnly: false,
          notes: "",
        },
      ],
    }),
  );
}

function page(slug: string) {
  return ProgramPage({ params: Promise.resolve({ slug }) });
}

describe("/programs/[slug] detail", () => {
  beforeEach(() => {
    withProgram();
  });

  it("renders a seeded program with its facts and only its own sessions", async () => {
    const html = await renderPage(await page("strength-foundations"));

    expect(html).toContain("Sample Strength Foundations");
    expect(html).toContain("Beginner");
    expect(html).toContain("At a glance");
    expect(html).toContain("Sessions this week");
    expect(html).toContain(">2<");
    expect(html).toContain("6:00 pm");
    expect(html).toContain("7:00 am");
    expect(html).not.toContain("9:00 am");
    expect(html).not.toContain("class=\"empty-state");
  });

  it("orders the weekly sessions by weekday", async () => {
    const html = await renderPage(await page("strength-foundations"));

    expect(html.indexOf(">Monday<")).toBeLessThan(html.indexOf(">Tuesday<"));
  });

  it("reserves image dimensions so the detail media does not shift", async () => {
    const html = await renderPage(await page("strength-foundations"));

    expect(html).toContain('style="aspect-ratio:1200 / 800"');
    expect(html).toContain('width="1200" height="800"');
    expect(html).toContain('alt="Sample training floor"');
  });

  it("says so when a program has no sessions this week", async () => {
    vi.mocked(getContent).mockResolvedValue(
      makeSiteContent({ programs: [makeProgram("strength-foundations")], schedule: [] }),
    );
    const html = await renderPage(await page("strength-foundations"));

    expect(html).toContain("No sessions are scheduled for this program this week.");
    expect(html).toContain('href="/schedule"');
  });

  it("treats an unknown slug as not found instead of rendering an empty page", async () => {
    await expect(page("no-such-program")).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/);
  });

  it("emits no metadata for an unknown slug", async () => {
    expect(await generateMetadata({ params: Promise.resolve({ slug: "no-such-program" }) })).toEqual({});
  });

  it("emits the program title for a seeded slug", async () => {
    const metadata = await generateMetadata({ params: Promise.resolve({ slug: "strength-foundations" }) });
    expect(String(metadata.title)).toContain("Sample Strength Foundations");
  });
});
