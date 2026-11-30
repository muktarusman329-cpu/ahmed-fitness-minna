import path from "node:path";
import { differenceHash, hamming } from "./demo-images/hash";
import { inspectCandidate } from "./demo-images/filters";
import { writeContactSheet, type SlotStats } from "./demo-images/contact-sheet";
import { downloadThumbnail } from "./demo-images/downloads";
import { ingestManualCandidates } from "./demo-images/manual";
import {
  apiProvidersFor,
  candidatesFile,
  loadLocalEnv,
  manualCandidatesFile,
  parseArgs,
  providerInfo,
  readTodo,
  rejectedSchema,
  rejectionFile,
  repoRoot,
  writeJson,
  type ApiProvider,
  type Candidate,
  type Provider,
  type Rejected,
} from "./demo-images/shared";
import {
  ProviderError,
  requestSpacingMs,
  searchProvider,
  type RawCandidate,
  type SearchContext,
  type SearchOutcome,
} from "./demo-images/providers";

loadLocalEnv();

const args = parseArgs(process.argv.slice(2));
const keys = {
  pexels: (process.env.PEXELS_API_KEY ?? "").trim(),
  pixabay: (process.env.PIXABAY_API_KEY ?? "").trim(),
  openverseClientId: (process.env.OPENVERSE_CLIENT_ID ?? "").trim(),
  openverseClientSecret: (process.env.OPENVERSE_CLIENT_SECRET ?? "").trim(),
};
const context: SearchContext = {
  pexelsKey: keys.pexels,
  pixabayKey: keys.pixabay,
  openverseClientId: keys.openverseClientId,
  openverseClientSecret: keys.openverseClientSecret,
  refresh: args.refresh,
};
const configuredProviders = apiProvidersFor(keys);
const available = args.providers.filter((provider) => configuredProviders.includes(provider));

function printNoSources(): void {
  console.error(
    "\nDemo photography is not downloaded: no API provider is configured and no manual images were found.\n",
  );
  console.error("Configuration options (never commit real keys):");
  console.error("  PIXABAY_API_KEY=...        primary provider; a standard key downloads up to 1280 px.");
  console.error("  OPENVERSE_CLIENT_ID=...    optional; Openverse also works anonymously.");
  console.error("  OPENVERSE_CLIENT_SECRET=...");
  console.error("  PEXELS_API_KEY=...         optional; Pexels only runs when this exists.");
  console.error("\nOr supply your own originals:");
  console.error("  1. Put images in demo-assets/manual-originals/<slot>/ or flat in that folder.");
  console.error("  2. Add demo-assets/manual-sources.csv with columns:");
  console.error("     slot,file,source_page_url,photographer,license_name,license_url");
  console.error("  3. Run: npm run demo:ingest, then npm run demo:fetch\n");
}

function pickShortlist(
  candidates: Candidate[],
  limit: number,
  usedIds: Set<string>,
): Candidate[] {
  const sorted = [...candidates].sort((a, b) => {
    if (a.provider === "manual" && b.provider !== "manual") return -1;
    if (b.provider === "manual" && a.provider !== "manual") return 1;
    return b.score - a.score;
  });
  const unused = sorted.filter((candidate) => !usedIds.has(candidate.id));
  const picked: Candidate[] = [];
  const seenProviders = new Set<Provider>();

  for (const candidate of unused) {
    if (picked.length >= Math.min(limit, 2)) break;
    if (seenProviders.has(candidate.provider)) continue;
    picked.push(candidate);
    seenProviders.add(candidate.provider);
  }
  for (const candidate of unused) {
    if (picked.length >= limit) break;
    if (!picked.includes(candidate)) picked.push(candidate);
  }
  // Reuse an image from another slot only when this slot cannot fill the sheet
  // with distinct candidates.
  for (const candidate of sorted) {
    if (picked.length >= limit) break;
    if (!picked.includes(candidate)) picked.push(candidate);
  }
  return picked;
}

const FALLBACK_QUERIES: Record<"people" | "equipment", string[]> = {
  people: ["gym workout", "personal trainer session", "group fitness class"],
  equipment: ["gym equipment", "weight room", "fitness studio interior"],
};

const AFRICAN_FALLBACK_QUERIES = [
  "black athlete gym",
  "african woman fitness",
  "black man workout",
];

// Pixabay allows 100/minute. Anonymous Openverse allows 20/minute and 200/day;
// the per-run cap keeps repeated runs well inside the daily allowance. Pexels
// allows 200/hour and is optional.
const SEARCH_BUDGET: Record<ApiProvider, number> = {
  pixabay: 150,
  openverse: 40,
  pexels: 180,
};

const PROVIDER_ORDER: Record<ApiProvider, number> = { pixabay: 0, openverse: 1, pexels: 2 };

function africanSignalCount(candidates: Candidate[]): number {
  return candidates.filter((candidate) =>
    candidate.signals.includes("african-subject-signal"),
  ).length;
}

function providerParts(counts: Record<Provider, number>): string {
  return (["pixabay", "openverse", "pexels", "manual"] as Provider[])
    .map((provider) => `${provider} ${counts[provider]}`)
    .join("  ");
}

async function main(): Promise<void> {
  const todo = await readTodo();
  for (const provider of args.providers) {
    if (available.includes(provider)) continue;
    if (provider === "openverse") {
      console.warn("warning   Openverse is unavailable this run.");
    } else {
      console.warn(
        `warning   ${providerInfo[provider].label} key missing; skipping it.` +
          (provider === "pexels" ? " Pexels is optional." : ""),
      );
    }
  }

  const slots = todo.slots.filter((slot) => !args.slots || args.slots.includes(slot.id));
  if (slots.length === 0) {
    console.error(`No slots matched ${args.slots?.join(", ") ?? "(none)"}.`);
    process.exit(1);
  }

  const manual = await ingestManualCandidates(todo, { generateThumbnails: !args.dryRun });
  for (const warning of manual.warnings) console.warn(`warning   ${warning}`);

  if (available.length === 0 && manual.files === 0) {
    printNoSources();
    process.exit(1);
  }

  if (!args.dryRun && manual.files > 0) {
    await writeJson(manualCandidatesFile, {
      generatedAt: new Date().toISOString(),
      slots: manual.candidates,
      warnings: manual.warnings,
    });
  }

  const result: Record<string, Candidate[]> = {};
  const stats: SlotStats = {};
  const rejected: Rejected[] = [];
  const shortlistedIds = new Set<string>();
  const shortlistHashes: string[] = [];
  const failedProviders = new Set<ApiProvider>();
  const budgetWarned = new Set<ApiProvider>();
  const providerSearchCounts: Record<ApiProvider, number> = {
    pixabay: 0,
    openverse: 0,
    pexels: 0,
  };
  let searchCalls = 0;
  let thumbnails = 0;

  for (const [index, slot] of slots.entries()) {
    const label = `[${index + 1}/${slots.length}] ${slot.id}`;
    const candidates: Candidate[] = [...(manual.candidates[slot.id] ?? [])];
    const slotProviders = available
      .filter((provider) => slot.providers.includes(provider))
      .sort((a, b) => PROVIDER_ORDER[a] - PROVIDER_ORDER[b]);
    const usedQueries = new Set<string>();
    const goodByProvider: Record<Provider, number> = {
      pixabay: 0,
      openverse: 0,
      pexels: 0,
      manual: candidates.length,
    };

    const consider = (provider: ApiProvider, raw: RawCandidate, query: string): void => {
      const inspection = inspectCandidate({
        slot,
        alt: raw.alt,
        tags: raw.tags,
        width: raw.width,
        height: raw.height,
        availableLongEdge: raw.availableLongEdge,
        provider,
      });
      if (inspection.reasons.length > 0) {
        rejected.push({
          slot: slot.id,
          provider,
          providerId: raw.providerId,
          query,
          reasons: inspection.reasons,
        });
        return;
      }
      const id = `${provider}-${raw.providerId}`;
      if (candidates.some((candidate) => candidate.id === id)) return;
      candidates.push({
        id,
        slot: slot.id,
        provider,
        providerId: raw.providerId,
        pageUrl: raw.pageUrl,
        photographer: raw.photographer,
        photographerUrl: raw.photographerUrl,
        sourceName: raw.sourceName,
        licenseName: raw.licenseName,
        licenseUrl: raw.licenseUrl,
        query,
        alt: raw.alt,
        tags: raw.tags,
        width: raw.width,
        height: raw.height,
        availableLongEdge: raw.availableLongEdge,
        thumbnailFile: "",
        thumbnailUrl: raw.thumbnailUrl,
        originalFile: "",
        originalUrl: raw.originalUrl,
        downloadedAt: "",
        score: inspection.score,
        signals: inspection.signals,
        aiStatus: "unverified",
      });
      goodByProvider[provider] += 1;
    };

    const runQuery = async (provider: ApiProvider, query: string): Promise<void> => {
      if (failedProviders.has(provider)) return;
      const key = `${provider}|${query}`;
      if (usedQueries.has(key)) return;
      if (providerSearchCounts[provider] >= SEARCH_BUDGET[provider]) {
        if (!budgetWarned.has(provider)) {
          budgetWarned.add(provider);
          console.warn(`budget    ${provider}: per-run search budget reached; skipping later queries.`);
        }
        return;
      }
      usedQueries.add(key);
      let outcome: SearchOutcome;
      try {
        console.log(`search    ${label}  ${provider}  ${query}`);
        outcome = await searchProvider(provider, slot, query, context);
        providerSearchCounts[provider] += 1;
        searchCalls += 1;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`error     ${provider}: ${message}`);
        if (
          error instanceof ProviderError &&
          (error.status === 401 || error.status === 403 || error.status === 429)
        ) {
          failedProviders.add(provider);
        }
        rejected.push({
          slot: slot.id,
          provider,
          providerId: "-",
          query,
          reasons: [`search failed: ${message}`],
        });
        return;
      } finally {
        await new Promise((resolve) => setTimeout(resolve, requestSpacingMs(provider)));
      }

      for (const skip of outcome.skipped) {
        rejected.push({
          slot: slot.id,
          provider,
          providerId: skip.providerId,
          query,
          reasons: skip.reasons,
        });
      }
      for (const raw of outcome.candidates) consider(provider, raw, query);
    };

    for (const provider of slotProviders) {
      for (const query of slot.queries[provider] ?? []) {
        if (failedProviders.has(provider)) break;
        await runQuery(provider, query);
      }
    }

    // Openverse stays a second source: its configured queries only, so the
    // anonymous daily allowance is not spent on generic fallbacks.
    const fallbackProviders = slotProviders.filter((provider) => provider !== "openverse");
    const fallbackQueries = [
      ...FALLBACK_QUERIES[slot.subject],
      ...(slot.subject === "people" ? AFRICAN_FALLBACK_QUERIES : []),
    ];
    for (const query of fallbackQueries) {
      if (candidates.length >= 4) break;
      for (const provider of fallbackProviders) await runQuery(provider, query);
    }

    if (slot.subject === "people" && candidates.length > 0) {
      for (const query of AFRICAN_FALLBACK_QUERIES) {
        if (africanSignalCount(candidates) / candidates.length >= 0.7) break;
        for (const provider of fallbackProviders) await runQuery(provider, query);
      }
    }

    stats[slot.id] = {
      good: candidates.length,
      african: africanSignalCount(candidates),
      byProvider: { ...goodByProvider },
    };

    const shortlist = pickShortlist(candidates, todo.defaults.candidatesPerSlot, shortlistedIds);
    for (const candidate of shortlist) shortlistedIds.add(candidate.id);
    const shown: Candidate[] = [];
    for (const candidate of shortlist) {
      if (args.dryRun) {
        shown.push(candidate);
        continue;
      }
      try {
        let thumbnailFile = candidate.thumbnailFile;
        if (candidate.provider !== "manual") {
          const thumbnail = await downloadThumbnail(candidate, args.refresh);
          thumbnailFile = thumbnail.file;
          thumbnails += 1;
        }
        if (!thumbnailFile) {
          throw new Error("thumbnail is missing");
        }
        const hash = await differenceHash(path.join(repoRoot, thumbnailFile));
        if (shortlistHashes.some((other) => hamming(other, hash) <= 4)) {
          rejected.push({
            slot: slot.id,
            provider: candidate.provider,
            providerId: candidate.providerId,
            query: candidate.query,
            reasons: ["near-duplicate of another shortlisted demo image"],
          });
          continue;
        }
        shortlistHashes.push(hash);
        shown.push({ ...candidate, thumbnailFile });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        rejected.push({
          slot: slot.id,
          provider: candidate.provider,
          providerId: candidate.providerId,
          query: candidate.query,
          reasons: [message],
        });
      }
    }
    result[slot.id] = shown;
    const african = africanSignalCount(candidates);
    console.log(
      `shortlist ${label}  good ${candidates.length} (${providerParts(goodByProvider)})  ` +
        `shown ${shown.length}/${shortlist.length}` +
        (candidates.length < 4 ? "  THIN(<4)" : "") +
        (slot.subject === "people" ? `  African signals ${african}/${candidates.length}` : ""),
    );
  }

  if (args.dryRun) {
    console.log(`\nDry run: ${searchCalls} searches, no files downloaded.`);
    return;
  }

  const rejectedParsed = rejected.map((item) => rejectedSchema.parse(item));
  await writeJson(candidatesFile, {
    generatedAt: new Date().toISOString(),
    slots: result,
    rejected: rejectedParsed,
  });
  await writeJson(rejectionFile, rejectedParsed);
  await writeContactSheet(todo, result, rejectedParsed, stats);

  const good = (slotId: string): number => stats[slotId]?.good ?? 0;
  const peopleSlots = slots.filter((slot) => slot.subject === "people");
  const equipmentSlots = slots.filter((slot) => slot.subject === "equipment");
  const totalGood = slots.reduce((sum, slot) => sum + good(slot.id), 0);
  const peopleGood = peopleSlots.reduce((sum, slot) => sum + good(slot.id), 0);
  const africanGood = peopleSlots.reduce((sum, slot) => sum + (stats[slot.id]?.african ?? 0), 0);
  const equipmentGood = equipmentSlots.reduce((sum, slot) => sum + good(slot.id), 0);
  const equipmentRatio = totalGood > 0 ? equipmentGood / totalGood : 0;
  const africanRatio = peopleGood > 0 ? africanGood / peopleGood : 0;
  const thinSlots = slots.filter((slot) => good(slot.id) < 4);
  const emptySlots = slots.filter((slot) => (result[slot.id]?.length ?? 0) === 0);
  const sourceCounts = new Map<string, number>();
  const providerTotals: Record<Provider, number> = {
    pixabay: 0,
    openverse: 0,
    pexels: 0,
    manual: 0,
  };
  for (const list of Object.values(result)) {
    for (const candidate of list) {
      providerTotals[candidate.provider] += 1;
      sourceCounts.set(candidate.sourceName, (sourceCounts.get(candidate.sourceName) ?? 0) + 1);
    }
  }

  console.log("\nPer-slot pool (before thumbnails)");
  for (const slot of slots) {
    const stat = stats[slot.id] ?? { good: 0, african: 0, byProvider: {} };
    const byProvider = stat.byProvider;
    const flags = [
      stat.good < 4 ? "THIN(<4)" : "",
      slot.subject === "people" && stat.good > 0 && stat.african / stat.good < 0.7
        ? "LOW-AFRICAN-SIGNAL"
        : "",
    ].filter(Boolean);
    console.log(
      `  ${slot.id.padEnd(22)} good ${String(stat.good).padStart(3)}` +
        `  pixabay ${String(byProvider.pixabay ?? 0).padStart(3)}` +
        `  openverse ${String(byProvider.openverse ?? 0).padStart(3)}` +
        `  pexels ${String(byProvider.pexels ?? 0).padStart(3)}` +
        `  manual ${String(byProvider.manual ?? 0).padStart(3)}` +
        `  shown ${result[slot.id]?.length ?? 0}/${stat.good}` +
        `  African ${stat.african}/${stat.good}` +
        (flags.length > 0 ? `  ${flags.join(" ")}` : ""),
    );
  }

  console.log("\nSummary");
  console.log(
    `  search calls: ${searchCalls} (pixabay ${providerSearchCounts.pixabay}, ` +
      `openverse ${providerSearchCounts.openverse}${context.openverseClientId ? " auth configured" : " anonymous"}, ` +
      `pexels ${providerSearchCounts.pexels})`,
  );
  console.log(`  thumbnails:   ${thumbnails} downloaded`);
  console.log(`  good pool:    ${totalGood} candidates across ${slots.length} slots`);
  console.log(
    `  shown pool:   ${Object.values(result).reduce((sum, list) => sum + list.length, 0)} candidates ` +
      `(${providerParts(providerTotals)})`,
  );
  console.log(
    `  sources:      ${[...sourceCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([source, count]) => `${source} ${count}`)
      .join(", ")}`,
  );
  console.log(`  slots filled: ${Object.values(result).filter((list) => list.length > 0).length}/${slots.length}`);
  console.log(`  thin slots:   ${thinSlots.length}${thinSlots.length > 0 ? ` (${thinSlots.map((slot) => slot.id).join(", ")})` : ""}`);
  console.log(`  rejected:     ${rejected.length}`);
  console.log(
    `  equipment/empty: ${equipmentGood}/${totalGood} good candidates (${Math.round(equipmentRatio * 100)}%; target at least 33%)`,
  );
  console.log(
    `  African-subject signals: ${africanGood}/${peopleGood} people candidates (${Math.round(africanRatio * 100)}%; target at least 70%) — text signals only, verify visually.`,
  );
  if (emptySlots.length > 0) {
    console.error(`\nSlots with no usable shortlist: ${emptySlots.map((slot) => slot.id).join(", ")}`);
    console.error("Review the contact sheet and rejection report before approving.");
    process.exitCode = 1;
  }
  console.log("\nContact sheet: demo-assets/contact-sheet.html");
  console.log(
    "No image has been chosen. Copy demo-assets/selection.template.json to demo-assets/selection.json " +
      "and record one approved image ID per slot; selection.json is never written automatically.",
  );
}

main().catch((error: unknown) => {
  console.error(
    `\nFetch failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}\n`,
  );
  process.exit(1);
});
