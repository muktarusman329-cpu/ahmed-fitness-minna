import { writeFile } from "node:fs/promises";
import {
  contactSheetFile,
  escapeHtml,
  providerInfo,
  selectionTemplateFile,
  writeJson,
  type Candidate,
  type Provider,
  type Rejected,
  type TodoManifest,
} from "./shared";

export type SlotStats = Record<
  string,
  { good: number; african: number; byProvider: Record<string, number> }
>;

function assetSrc(file: string): string {
  const relative = file.replace(/^demo-assets\//, "");
  return relative.split("/").map(encodeURIComponent).join("/");
}

function candidateImageSrc(candidate: Candidate): string {
  return assetSrc(candidate.thumbnailFile || candidate.originalFile);
}

function rejectionSummary(rejected: Rejected[]): string {
  const counts = new Map<string, number>();
  for (const item of rejected) {
    for (const reason of item.reasons) {
      counts.set(reason, (counts.get(reason) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([reason, count]) => `<li><strong>${count}</strong> — ${escapeHtml(reason)}</li>`)
    .join("");
}

function providerFooter(providers: Provider[]): string {
  return providers
    .map((provider) => {
      const info = providerInfo[provider];
      if (provider === "manual") {
        return (
          "Manual images were supplied by the site owner through " +
          "<code>npm run demo:ingest</code>; each row records its own licence and source page, " +
          "shown per image above."
        );
      }
      if (provider === "openverse") {
        return (
          "Openverse results are aggregated from their original sources; each image keeps the " +
          "creator, source page and licence recorded above. Only CC0, Public Domain Mark and " +
          "CC BY images are accepted. See the " +
          `<a href="${info.homeUrl}" target="_blank" rel="noopener noreferrer">Openverse</a> ` +
          `<a href="${info.apiTermsUrl}" target="_blank" rel="noopener noreferrer">terms</a>.`
        );
      }
      return (
        `${escapeHtml(info.label)} images are subject to the ` +
        `<a href="${info.licenseUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(info.licenseName)}</a> ` +
        `and <a href="${info.apiTermsUrl}" target="_blank" rel="noopener noreferrer">API terms</a>.`
      );
    })
    .join(" ");
}

export async function writeContactSheet(
  todo: TodoManifest,
  slots: Record<string, Candidate[]>,
  rejected: Rejected[],
  stats: SlotStats = {},
): Promise<void> {
  const generated = new Date().toISOString();
  const providerCounts = new Map<Provider, number>();
  for (const list of Object.values(slots)) {
    for (const candidate of list) {
      providerCounts.set(candidate.provider, (providerCounts.get(candidate.provider) ?? 0) + 1);
    }
  }
  const contributors = [...providerCounts.keys()];

  const groups = [...new Set(todo.slots.map((slot) => slot.group))];
  const sections = groups
    .map((group) => {
      const groupSlots = todo.slots.filter((slot) => slot.group === group);
      const cards = groupSlots
        .map((slot) => {
          const list = slots[slot.id] ?? [];
          const stat = stats[slot.id];
          const good = stat?.good ?? list.length;
          const providerBreakdown = stat
            ? Object.entries(stat.byProvider)
                .filter(([, count]) => count > 0)
                .map(([provider, count]) => `${provider}: ${count}`)
                .join(" · ")
            : "";
          const items = list
            .map((candidate, index) => {
              const role = index === 0 ? "Primary" : `Alternate ${index}`;
              const tags = candidate.tags.length > 0
                ? candidate.tags.map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("")
                : "<span class=\"muted\">no API tags</span>";
              return `<article class="candidate">
  <div class="candidate__image">
    <img src="${escapeHtml(candidateImageSrc(candidate))}" alt="${escapeHtml(candidate.alt)}" loading="lazy" />
    <span class="role">${escapeHtml(role)}</span>
  </div>
  <div class="candidate__body">
    <p class="id"><code>${escapeHtml(candidate.id)}</code></p>
    <p class="source">${escapeHtml(candidate.sourceName)} · ${candidate.width} × ${candidate.height} px · score ${candidate.score}</p>
    <p><a href="${escapeHtml(candidate.pageUrl)}" target="_blank" rel="noopener noreferrer">Source page</a> ·
      photographer ${candidate.photographerUrl ? `<a href="${escapeHtml(candidate.photographerUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(candidate.photographer)}</a>` : escapeHtml(candidate.photographer || "not recorded")}
    </p>
    <p class="alt">${escapeHtml(candidate.alt)}</p>
    <p class="query">Query: ${escapeHtml(candidate.query)}</p>
    <p class="ai">AI status: <strong>unverified — needs human review</strong></p>
    <p class="tags">${tags}</p>
    <p class="signals">${candidate.signals.map((signal) => `<span>${escapeHtml(signal)}</span>`).join("")}</p>
    <p class="license">${escapeHtml(candidate.licenseName)} · <a href="${escapeHtml(candidate.licenseUrl)}" target="_blank" rel="noopener noreferrer">licence</a></p>
  </div>
</article>`;
            })
            .join("");

          return `<section class="slot" id="${escapeHtml(slot.id)}">
  <header class="slot__head">
    <div>
      <h3>${escapeHtml(slot.id)}</h3>
      <p>${escapeHtml(slot.group)} · ${escapeHtml(slot.subject)} · ${slot.width}×${slot.height} (${escapeHtml(slot.aspectRatio)}) · min source ${slot.minSourceLongEdge}px</p>
      <p class="muted">Target: <code>${escapeHtml(slot.configTarget)}</code> · ${escapeHtml(slot.altHint)}</p>
    </div>
    <span class="count">${list.length} shown · ${good} good${providerBreakdown ? ` (${escapeHtml(providerBreakdown)})` : ""}</span>
  </header>
  ${good < 4 ? `<p class="note">Thin slot: fewer than 4 good candidates survived the filters. Widen the queries or add manual originals before approving.</p>` : ""}
  ${slot.notes ? `<p class="note">${escapeHtml(slot.notes)}</p>` : ""}
  <div class="candidates">${items || `<p class="empty">No candidates survived the filters. Widen the queries or add manual originals via demo-assets/manual-originals and demo-assets/manual-sources.csv.</p>`}</div>
</section>`;
        })
        .join("");

      return `<section class="group"><h2>${escapeHtml(group)}</h2>${cards}</section>`;
    })
    .join("");

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Demo photography review</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 32px; background: #0a1020; color: #ede9fe; font: 15px/1.55 system-ui, sans-serif; }
  h1, h2, h3 { line-height: 1.15; }
  h1 { margin: 0 0 8px; font-size: 30px; }
  h2 { margin: 42px 0 14px; padding-bottom: 8px; border-bottom: 1px solid #1b2640; font-size: 22px; text-transform: capitalize; }
  h3 { margin: 0; font-size: 17px; }
  a { color: #a78bfa; }
  code { color: #67e8f9; font-size: 13px; }
  .lede { max-width: 950px; color: #a9b0c9; }
  .warn { margin: 18px 0; padding: 14px 18px; border: 1px solid rgba(251, 191, 36, .45); border-radius: 10px; background: rgba(251, 191, 36, .08); max-width: 1000px; }
  .warn strong { color: #fde68a; }
  .summary { display: flex; flex-wrap: wrap; gap: 8px; margin: 16px 0 4px; }
  .summary span { padding: 5px 10px; border: 1px solid #1b2640; border-radius: 999px; color: #a9b0c9; font-size: 13px; }
  .group { margin-top: 8px; }
  .slot { margin: 22px 0 30px; padding: 18px; border: 1px solid #1b2640; border-radius: 14px; background: #0f172a; }
  .slot__head { display: flex; flex-wrap: wrap; gap: 12px; align-items: start; justify-content: space-between; }
  .slot__head p { margin: 4px 0 0; color: #a9b0c9; font-size: 13px; }
  .count { padding: 4px 10px; border: 1px solid #1b2640; border-radius: 999px; color: #a9b0c9; font-size: 12px; }
  .note { margin: 10px 0 0; color: #fde68a; font-size: 13px; }
  .candidates { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 14px; margin-top: 16px; }
  .candidate { overflow: hidden; border: 1px solid #1b2640; border-radius: 12px; background: #111a2e; }
  .candidate__image { position: relative; aspect-ratio: 4/3; background: #131c31; }
  .candidate__image img { width: 100%; height: 100%; object-fit: contain; }
  .role { position: absolute; top: 10px; left: 10px; padding: 3px 8px; border-radius: 999px; background: rgba(10, 16, 32, .86); color: #ede9fe; font-size: 12px; }
  .candidate__body { padding: 12px 14px 14px; }
  .candidate__body p { margin: 4px 0; color: #a9b0c9; font-size: 12.5px; overflow-wrap: anywhere; }
  .candidate__body .id { margin-top: 0; }
  .candidate__body .alt { color: #ede9fe; }
  .candidate__body .ai { color: #fde68a; }
  .candidate__body .download { display: none; }
  .tags, .signals { display: flex; flex-wrap: wrap; gap: 4px; }
  .tag, .signals span { padding: 2px 6px; border: 1px solid #1b2640; border-radius: 999px; font-size: 11px; }
  .muted { color: #7d859e; }
  .empty { color: #f87171; font-size: 13px; }
  details { margin-top: 36px; color: #a9b0c9; }
  details ul { columns: 2; gap: 28px; }
  footer { margin-top: 44px; padding-top: 18px; border-top: 1px solid #1b2640; color: #7d859e; font-size: 12.5px; max-width: 1000px; }
</style>
</head>
<body>
<h1>Demo photography review</h1>
<p class="lede">Generated ${escapeHtml(generated)}. Candidate previews are self-hosted thumbnails under <code>demo-assets/thumbnails/</code>; full-resolution files are downloaded only after you approve an ID. Nothing here is hotlinked.</p>
<div class="warn">
  <strong>Human approval gate.</strong> Approve exactly one image ID per slot. The fetch script
  writes only <code>demo-assets/selection.template.json</code>; it does not create
  <code>selection.json</code>. Copy the template yourself, put the approved ID against each slot,
  and run <code>npm run demo:process</code>. Until then the selection is not final. Check every
  face, logo, watermark, AI artifact, clothing, age and licence fit visually. Neither the API
  metadata nor the file can prove an image is not AI-generated, so every candidate is marked
  <strong>AI status: unverified</strong> and needs human review. Stock portraits used for sample
  testimonials are illustrative only.
</div>
<div class="summary">
  <span>${todo.slots.length} slots</span>
  <span>${Object.values(slots).reduce((sum, list) => sum + list.length, 0)} shortlisted images</span>
  ${todo.defaults.providers.map((provider) => `<span>${escapeHtml(providerInfo[provider].label)}: ${providerCounts.get(provider) ?? 0}</span>`).join("")}
  <span>${rejected.length} rejected</span>
</div>
${sections}
<details>
  <summary>Rejected candidates and reasons (${rejected.length})</summary>
  <ul>${rejectionSummary(rejected) || "<li>None</li>"}</ul>
</details>
<footer>
  ${providerFooter(contributors)}
  Photographer credits, source pages and licences are recorded per image above and appear on the demo credits page.
</footer>
</body>
</html>
`;

  await writeFile(contactSheetFile, html, "utf8");
  const template: Record<string, string> = {};
  for (const slot of todo.slots) template[slot.id] = "";
  await writeJson(selectionTemplateFile, template);
  console.log(`contact  ${contactSheetFile}`);
}
