// Local replacement for the marketplace `audit-components.mjs` script, which cannot run
// here because it does `await import("fast-glob")` and that package is not installed.
// Zero dependencies: Node built-ins only, so `npm run design:audit` always works.
//
// It reads design.qa.yaml (the machine-readable contract) plus the reviewed exception list
// mirrored there from DESIGN.md, and reports where src/ drifts away from the primitives.
//
//   node scripts/design-audit.mjs                    audit, gate against the committed budget
//   node scripts/design-audit.mjs --update-budget    write the current counts as the budget
//   node scripts/design-audit.mjs --budget=rule:n    override one rule's budget for one run
//   node scripts/design-audit.mjs --budget-all=n     set every rule's budget for one run
//
// Exit code: 0 when no rule exceeds its budget, 1 when one or more do.

import { globSync, mkdirSync, readFileSync, existsSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const CONFIG_FILE = path.join(ROOT, "design.qa.yaml");
const BASELINE_FILE = path.join(ROOT, ".design-qa", "audit-baseline.json");
const REPORT_FILE = path.join(ROOT, ".design-qa", "reports", "design-audit.json");
const SUPPRESS_MARKER = "design-audit:allow";
const EXAMPLES_PER_RULE = 12;

// Source-only scanner: never walk build output, caches or fixtures.
const SKIP_DIRS = new Set([
  "node_modules",
  ".next",
  ".git",
  "dist",
  "coverage",
  ".demo-data",
  ".design-qa",
  ".screenshots",
  ".shots",
  ".pw-session",
  ".playwright-artifacts",
  ".toast-playwright-results",
]);

const RULES = [
  "raw-interactive-element",
  "button-class-family",
  "duplicate-field-component",
  "hand-wired-describedby",
  "literal-hex-colour",
  "empty-state-implementation",
  "inline-svg-outside-icons",
  "icon-size-off-scale",
];

const RULE_LABELS = {
  "raw-interactive-element": "raw interactive element outside an approved zone (DESIGN.md rule 1)",
  "button-class-family": 'hand-written button class family instead of <Button> (rule 2)',
  "duplicate-field-component": "local <label> + control pair instead of <Field> (rule 4)",
  "hand-wired-describedby": "aria-describedby wired by hand instead of by <Field> (rule 4)",
  "literal-hex-colour": "literal hex colour where a token exists (rule 3)",
  "empty-state-implementation": "hand-rolled empty state instead of <EmptyState> (rule 2)",
  "inline-svg-outside-icons": "hand-rolled <svg> outside the icon module (rule 8)",
  "icon-size-off-scale": "icon size outside the ICON_SIZES scale (rule 8)",
};

/* ------------------------------------------------------------------ config --- */

// A tiny line-based reader, because design.qa.yaml is a flat-ish document of mappings,
// lists of scalars and lists of one-key maps. Indentation drives the nesting; no YAML
// dependency is added for it.
function parseSimpleYaml(text) {
  const lines = text.split(/\r?\n/);
  const root = {};
  const stack = [{ indent: -1, container: root }];

  for (let at = 0; at < lines.length; at += 1) {
    const rawLine = lines[at];
    if (!rawLine.trim() || /^\s*#/.test(rawLine)) continue;

    const indent = rawLine.match(/^\s*/)[0].length;
    const line = rawLine.trim();
    const isItem = line === "-" || line.startsWith("- ");
    const body = isItem ? line.slice(1).trim() : line;

    while (stack.length > 1 && indent <= stack.at(-1).indent) stack.pop();
    let parent = stack.at(-1).container;

    if (isItem) {
      if (!Array.isArray(parent)) continue;
      if (!body) continue;
      if (body.startsWith("{")) {
        parent.push(parseScalar(body));
        continue;
      }
      const pair = splitPair(stripComment(body));
      if (pair) {
        const item = { [pair.key]: parseScalar(pair.value) };
        parent.push(item);
        stack.push({ indent, container: item });
      } else {
        parent.push(parseScalar(stripComment(body)));
      }
      continue;
    }

    const pair = splitPair(stripComment(body));
    if (!pair) continue;

    if (pair.value === "") {
      const child = startsList(lines, at) ? [] : {};
      parent[pair.key] = child;
      stack.push({ indent, container: child });
    } else {
      parent[pair.key] = parseScalar(pair.value);
    }
  }
  return root;
}

function startsList(lines, at) {
  for (let i = at + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.trim() || /^\s*#/.test(line)) continue;
    return line.trim().startsWith("- ");
  }
  return false;
}

function stripComment(value) {
  let quote = null;
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "#" && (i === 0 || /\s/.test(value[i - 1]))) return value.slice(0, i).trim();
  }
  return value.trim();
}

function splitPair(text) {
  const match = text.match(/^([^:{}]+):\s*(.*)$/);
  if (!match) return null;
  return { key: match[1].trim(), value: match[2].trim() };
}

function parseScalar(text) {
  const value = text.replace(/^["']|["']$/g, "");
  if (value.startsWith("{") && value.endsWith("}")) {
    const out = {};
    for (const part of value.slice(1, -1).split(",")) {
      const pair = splitPair(part.trim());
      if (pair) out[pair.key] = parseScalar(pair.value);
    }
    return out;
  }
  if (value === "true") return true;
  if (value === "false") return false;
  const num = Number(value);
  return value !== "" && Number.isFinite(num) ? num : value;
}

function loadConfig() {
  if (!existsSync(CONFIG_FILE)) fail(`Missing ${path.basename(CONFIG_FILE)} — nothing to audit against.`);
  const doc = parseSimpleYaml(readFileSync(CONFIG_FILE, "utf8"));
  const components = doc.components ?? {};

  const allowedRawFiles = asStringList(components.allowedRawElementFiles);
  const libraryPatterns = asStringList(components.libraryImportPatterns);
  const policy = components.rawElementPolicy ?? {};
  // `prefer-design-system` tags are checked; `allow` tags (tables) are left alone.
  const rawTags = Object.entries(policy)
    .filter(([, verdict]) => verdict === "prefer-design-system")
    .map(([tag]) => tag);
  const exceptions = Array.isArray(components.rawElementExceptions) ? components.rawElementExceptions : [];
  const allowedColors = asStringList(doc.debt?.allowedColorValues).map(normalizeHex);
  const iconFiles = asStringList(doc.icons?.moduleFiles);
  const iconSizes = (Array.isArray(doc.icons?.sizes) ? doc.icons.sizes : [])
    .map((value) => Number(value))
    .filter(Number.isFinite);

  if (!allowedRawFiles.length) fail("design.qa.yaml has no components.allowedRawElementFiles.");
  if (!rawTags.length) fail("design.qa.yaml has no components.rawElementPolicy entries to check.");
  if (!asStringList(doc.code?.include).length) fail("design.qa.yaml has no code.include patterns.");
  if (!iconFiles.length) fail("design.qa.yaml has no icons.moduleFiles.");
  if (!iconSizes.length) fail("design.qa.yaml has no icons.sizes.");

  return { doc, allowedRawFiles, libraryPatterns, rawTags, exceptions, allowedColors, iconFiles, iconSizes };
}

function asStringList(value) {
  return Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
}

/* ------------------------------------------------------------ file walking --- */

function collectFiles(includePatterns) {
  const files = new Set();
  for (const pattern of includePatterns) {
    let matches = [];
    try {
      matches = globSync(pattern, { cwd: ROOT, exclude: isSkippedPath });
    } catch (error) {
      fail(`Could not glob "${pattern}": ${error instanceof Error ? error.message : String(error)}`);
    }
    for (const match of matches) {
      const rel = toPosix(path.relative(ROOT, path.resolve(ROOT, match)));
      if (isSkippedPath(rel)) continue;
      files.add(rel);
    }
  }
  return [...files].sort();
}

function isSkippedPath(name) {
  return toPosix(name).split("/").some((part) => SKIP_DIRS.has(part));
}

function toPosix(p) {
  return p.split(path.sep).join("/");
}

function isTestFile(rel) {
  return /\.(test|spec)\.(ts|tsx)$/.test(rel) || rel.startsWith("src/test/");
}

/* ------------------------------------------------------------- tag reading --- */

// Reads a JSX opening tag that may span lines, honouring quotes and {expressions}.
function readOpeningTag(text, start) {
  let depth = 0;
  let quote = null;
  for (let i = start + 1; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === "{") depth += 1;
    else if (ch === "}") depth -= 1;
    else if (ch === ">" && depth === 0) return text.slice(start, i + 1);
    if (i - start > 6000) break;
  }
  return null;
}

// One-entry line index: scanning is sequential per file, so caching the newline offsets
// turns the per-tag line lookup from O(n) into a binary search.
let lastIndex = null;
let lastOffsets = null;

function lineOffsets(text) {
  if (lastIndex === text) return lastOffsets;
  const offsets = [0];
  for (let i = 0; i < text.length; i += 1) if (text[i] === "\n") offsets.push(i + 1);
  lastIndex = text;
  lastOffsets = offsets;
  return offsets;
}

function lineOf(text, index) {
  const offsets = lineOffsets(text);
  let low = 0;
  let high = offsets.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (offsets[mid] <= index) low = mid;
    else high = mid - 1;
  }
  return low + 1;
}

function snippetAt(text, index) {
  const offsets = lineOffsets(text);
  let low = 0;
  let high = offsets.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (offsets[mid] <= index) low = mid;
    else high = mid - 1;
  }
  const lineStart = offsets[low];
  let lineEnd = text.indexOf("\n", lineStart);
  if (lineEnd === -1) lineEnd = text.length;
  return text.slice(lineStart, lineEnd).trim().slice(0, 140);
}

// Every `<tag` opening (native and component), outside comments, with its full tag text.
// Component tags are included because a button skin is usually passed *to* `<Button>`
// as `className`, which is exactly what DESIGN.md rule 2 forbids.
function findElements(text) {
  const out = [];
  const stripped = stripComments(text);
  for (let i = 0; i < stripped.length; i += 1) {
    if (stripped[i] !== "<") continue;
    const before = i === 0 ? "" : stripped[i - 1];
    if (/[A-Za-z0-9_$)"'`]/.test(before)) continue;
    const match = stripped.slice(i, i + 40).match(/^<([A-Za-z][A-Za-z0-9]*)\b/);
    if (!match) continue;
    const tagText = readOpeningTag(stripped, i);
    if (!tagText) continue;
    out.push({
      name: match[1],
      index: i,
      line: lineOf(text, i),
      tag: directAttributes(tagText),
    });
    // Resume just after the tag name so elements nested inside this tag's own
    // {expressions} (children, `actions={<Button …/>}`) are still visited.
    i += match[0].length - 1;
  }
  return out;
}

// Keeps the tag's own attributes but blanks {…} regions that contain a nested element,
// so `<SettingsCard actions={<Button className="cms-btn" />}>` reports the Button, not
// the card. Template-literal class names contain no element and are preserved.
function directAttributes(tagText) {
  let out = "";
  let depth = 0;
  let regionStart = -1;
  let quote = null;
  for (let i = 0; i < tagText.length; i += 1) {
    const ch = tagText[i];
    if (depth === 0) {
      if (ch === "{") {
        depth = 1;
        regionStart = i;
        continue;
      }
      out += ch;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") quote = quote === ch ? null : quote;
    if (!quote && (ch === "{" || ch === "(" || ch === "[")) depth += 1;
    else if (!quote && (ch === "}" || ch === ")" || ch === "]")) {
      depth -= 1;
      if (depth === 0) {
        const region = tagText.slice(regionStart + 1, i);
        out += /<[A-Za-z]/.test(region) ? " " : tagText.slice(regionStart, i + 1);
      }
    }
  }
  return out.replace(/\s+/g, " ").trim();
}

// Blanks comment bodies with spaces so offsets (and therefore line numbers) survive.
function stripComments(text) {
  const chars = [...text];
  let quote = null;
  let inLine = false;
  let inBlock = false;
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    const next = chars[i + 1];
    if (inLine) {
      if (ch === "\n") inLine = false;
      else chars[i] = " ";
      continue;
    }
    if (inBlock) {
      if (ch === "*" && next === "/") {
        chars[i] = " ";
        chars[i + 1] = " ";
        i += 1;
        inBlock = false;
      } else if (ch !== "\n") {
        chars[i] = " ";
      }
      continue;
    }
    if (quote) {
      if (ch === quote && chars[i - 1] !== "\\") quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === "/" && next === "*") {
      inBlock = true;
      chars[i] = " ";
      chars[i + 1] = " ";
      i += 1;
      continue;
    }
    if (ch === "/" && next === "/") {
      inLine = true;
      continue;
    }
  }
  return chars.join("");
}

/* ------------------------------------------------------------------ helpers --- */

function globToRegExp(glob) {
  let out = "";
  for (let i = 0; i < glob.length; i += 1) {
    const ch = glob[i];
    if (ch === "*") {
      if (glob[i + 1] === "*") {
        const eatsSlash = glob[i + 2] === "/";
        out += eatsSlash ? "(?:.*/)?" : ".*";
        i += eatsSlash ? 2 : 1;
        continue;
      }
      out += "[^/]*";
      continue;
    }
    if (ch === "?") {
      out += "[^/]";
      continue;
    }
    out += ch.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${out}$`);
}

function matchesAny(rel, globs) {
  return globs.some((glob) => globToRegExp(glob).test(rel));
}

function normalizeHex(value) {
  let hex = String(value).trim().toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(hex)) hex = `#${[...hex.slice(1)].map((c) => c + c).join("")}`;
  return hex;
}

function attr(tagText, name) {
  const match = tagText.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|\\{([^{}]*(?:\\{[^{}]*\\}[^{}]*)*)\\})`));
  return match ? (match[1] ?? match[2]).trim() : null;
}

function classTokens(tagText) {
  const value = attr(tagText, "className") ?? attr(tagText, "class") ?? "";
  return value.replace(/[{}"'`]/g, " ").split(/\s+/).filter(Boolean);
}

function importsLibrary(text, libraryPatterns) {
  return libraryPatterns.some((pattern) => text.includes(pattern.replace(/\/$/, "")));
}

function fail(message) {
  console.error(`design-audit: ${message}`);
  process.exit(1);
}

/* ------------------------------------------------------------------- rules --- */

function auditRawElements(rel, text, elements, config, findings, exempt) {
  if (matchesAny(rel, config.allowedRawFiles)) return;
  const rawTags = new Set(config.rawTags);
  for (const el of elements) {
    const isClickableBox = (el.name === "div" || el.name === "span") && /\bonClick\s*=/.test(el.tag);
    if (!rawTags.has(el.name) && !isClickableBox) continue;

    const kind = isClickableBox ? `clickable <${el.name} onClick>` : `<${el.name}>`;
    const site = {
      rule: "raw-interactive-element",
      file: rel,
      line: el.line,
      snippet: snippetAt(text, el.index),
      detail: kind,
      group: isClickableBox ? "clickable-box" : el.name,
    };
    const exception = findException(rel, el.tag, config.exceptions);
    if (exception) exempt.push({ ...site, reason: exception.reason ?? "documented exception" });
    else findings.push(site);
  }
}

// design.qa.yaml mirrors the reviewed exception paragraph in DESIGN.md. `match` is a
// substring the opening tag must contain, so an entry covers the documented control and
// not the whole file.
function findException(rel, tagText, exceptions) {
  for (const entry of exceptions) {
    if (!entry || typeof entry.file !== "string") continue;
    if (!globToRegExp(entry.file).test(rel)) continue;
    if (typeof entry.match === "string" && entry.match && !tagText.includes(entry.match)) continue;
    return entry;
  }
  return null;
}

function auditButtonClasses(rel, text, elements, config, findings) {
  if (matchesAny(rel, config.allowedRawFiles)) return;
  const usesPrimitives = importsLibrary(text, config.libraryPatterns);
  for (const el of elements) {
    const tokens = classTokens(el.tag);
    const families = new Set();
    for (const token of tokens) {
      const base = token.split("--")[0];
      // `btn`, `cms-btn`, `training-btn`, `training-icon-btn` … i.e. a button skin class.
      if (/^[a-z][a-z0-9_-]*$/.test(base) && /^(?:.*[-_])?btn$/.test(base)) families.add(base);
    }
    for (const family of families) {
      findings.push({
        rule: "button-class-family",
        file: rel,
        line: el.line,
        snippet: snippetAt(text, el.index),
        detail: `<${el.name}> family "${family}" — className="${tokens.join(" ")}"${usesPrimitives ? " (file already imports ui/)" : ""}`,
        group: family,
      });
    }
  }
}

function auditFields(rel, text, elements, config, findings, exempt) {
  if (matchesAny(rel, config.allowedRawFiles)) return;
  const usesPrimitives = importsLibrary(text, config.libraryPatterns);
  const controls = elements.filter((el) => ["input", "textarea", "select"].includes(el.name));
  const push = (site, controlTag) => {
    const exception = findException(rel, controlTag, config.exceptions);
    if (exception) exempt.push({ ...site, reason: exception.reason ?? "documented exception" });
    else findings.push(site);
  };

  // (a) a labelled field re-implemented locally: <label> with a control right after it.
  const claimed = new Set();
  for (const label of elements.filter((el) => el.name === "label")) {
    const control = controls.find((el) => el.line >= label.line && el.line - label.line <= 12);
    if (!control) continue;
    const key = `${label.line}:${control.name}`;
    if (claimed.has(key)) continue;
    claimed.add(key);
    push(
      {
        rule: "duplicate-field-component",
        file: rel,
        line: label.line,
        snippet: snippetAt(text, label.index),
        detail: `<label> + <${control.name}>${usesPrimitives ? " (file already imports ui/)" : ""}`,
        group: control.name,
      },
      control.tag,
    );
  }

  // (b) hand-wired described-by — Field derives it from the field id for its control child.
  for (const el of elements) {
    if (!/\baria-describedby\s*=/.test(el.tag)) continue;
    push(
      {
        rule: "hand-wired-describedby",
        file: rel,
        line: el.line,
        snippet: snippetAt(text, el.index),
        detail: `<${el.name}> sets aria-describedby directly`,
        group: el.name,
      },
      el.tag,
    );
  }
}

const HEX = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g;
const TOKEN_DEF = /(--[A-Za-z0-9-]+)\s*:\s*([^;{}]*)/g;

// A custom-property declaration is the token's definition, not a usage of it. Removing the
// declaration text keeps `:root { --brand: #e02020; }` out of the findings while leaving
// `.used { color: #e02020; }` in them.
function stripTokenDefinitions(line) {
  return line.replace(TOKEN_DEF, (match) => " ".repeat(match.length));
}

function tokenMap(lines) {
  const map = new Map();
  for (const line of lines) {
    for (const match of line.matchAll(TOKEN_DEF)) {
      for (const hex of match[2].match(HEX) ?? []) {
        const normalized = normalizeHex(hex);
        if (!map.has(normalized)) map.set(normalized, match[1]);
      }
    }
  }
  return map;
}

function auditHexColours(rel, text, config, findings) {
  const isPrimitive = matchesAny(rel, ["src/components/ui/**"]);
  const isCss = rel.endsWith(".css");
  if (!isPrimitive && !isCss) return;

  // Comment blocks are prose (the brand table in the globals.css header, for instance);
  // only declarations are design debt. Offsets are preserved, so line numbers hold.
  const body = isCss ? stripComments(text) : text;
  const lines = body.split(/\r?\n/);
  const original = text.split(/\r?\n/);
  const tokenByHex = isCss ? tokenMap(lines) : new Map();

  for (let i = 0; i < lines.length; i += 1) {
    const line = isCss ? stripTokenDefinitions(lines[i]) : lines[i];
    for (const hex of line.match(HEX) ?? []) {
      const normalized = normalizeHex(hex);
      if (!isPrimitive && config.allowedColors.includes(normalized)) continue;
      const token = tokenByHex.get(normalized);
      findings.push({
        rule: "literal-hex-colour",
        file: rel,
        line: i + 1,
        snippet: (original[i] ?? line).trim().slice(0, 140),
        detail: isPrimitive
          ? `${hex} in a shared primitive — speak in tokens`
          : token
            ? `${hex} where ${token} exists`
            : `${hex} with no token defined yet`,
        group: isPrimitive ? "ui primitive" : (token ?? `${normalized} (no token)`),
      });
    }
  }
}

const EMPTY_TOKEN = /(?:^|[-_])(?:empty|no-data|nothing|blank)(?:[-_]|$)/;
const CARD_TOKEN = /(?:^|[-_])(?:card|panel|box|grid|list|table|section|sheet|modal)(?:[-_]|$)/;
// Line-anchored after a markup/expression/string delimiter, so an in-sentence "no"
// or a word such as "Note" never reads as empty-state copy.
const EMPTY_COPY =
  /(?:>|^|["'`{])\s*(?:No|None|Nothing|There (?:is|are) no|You have no|Not yet)(?:\s|\b(?:records|items|sessions|members)\b)/;
const BLOCK_TAGS = new Set(["p", "div", "li", "span", "dd", "dt", "h2", "h3", "h4"]);

function innerText(text, fromIndex) {
  const close = text.indexOf(">", fromIndex);
  if (close === -1) return "";
  const rest = text.slice(close + 1, close + 200);
  const stop = rest.search(/[<{]/);
  return (stop === -1 ? rest : rest.slice(0, stop)).trim();
}

function hasEmptyCopy(text, fromIndex) {
  const own = innerText(text, fromIndex);
  // A non-empty own text settles it: "Current membership" is a label, not a no-data note.
  if (own) return EMPTY_COPY.test(`>${own}`);
  // Otherwise the copy may come from an expression child on the next line or two.
  const window = text.slice(fromIndex, fromIndex + 400).split(/\r?\n/).slice(1, 3).join("\n");
  return EMPTY_COPY.test(window);
}

function tagsInWindow(text, fromIndex, lines = 10) {
  const window = text
    .slice(fromIndex, fromIndex + 900)
    .split(/\r?\n/)
    .slice(0, lines + 1)
    .join("\n");
  const found = new Set();
  for (const tag of ["svg", "p", "h2", "h3", "h4"]) if (new RegExp(`<${tag}\\b`).test(window)) found.add(tag);
  return [...found].sort().join("+");
}

function auditEmptyStates(rel, text, elements, config, findings) {
  if (matchesAny(rel, config.allowedRawFiles)) return;
  for (const el of elements) {
    if (!BLOCK_TAGS.has(el.name)) continue;
    const tokens = classTokens(el.tag);
    const emptyToken = tokens.find((token) => EMPTY_TOKEN.test(token));
    const cardToken = tokens.find((token) => CARD_TOKEN.test(token));
    if (!emptyToken && !cardToken) continue;
    // An `*-empty` class alone is not proof (dashboard-empty__index is an eyebrow label):
    // the block has to carry no-data copy here or in the lines straight after it.
    if (!hasEmptyCopy(text, el.index)) continue;

    const family = (emptyToken ?? cardToken).split(/(?:__|--)/)[0];
    const shape = tagsInWindow(text, el.index);
    findings.push({
      rule: "empty-state-implementation",
      file: rel,
      line: el.line,
      snippet: snippetAt(text, el.index),
      detail: `class "${emptyToken ?? cardToken}" + no-data copy${shape ? ` [${shape}]` : ""} — EmptyState covers this shape`,
      group: family,
    });
  }
}

// Rule 8a: the icon vocabulary lives in src/components/ui/Icons.tsx. A hand-rolled <svg>
// anywhere else quietly re-creates the stroke/size contract that module already guarantees,
// which is how five competing weights appeared in the first place. design.qa.yaml lists the
// few drawings that are not icons at all (a chart plot, a third-party brand mark, a fallback).
function auditInlineSvg(rel, text, config, findings) {
  if (matchesAny(rel, config.iconFiles)) return;
  for (const el of findElements(text)) {
    if (el.name !== "svg") continue;
    findings.push({
      rule: "inline-svg-outside-icons",
      file: rel,
      line: el.line,
      snippet: snippetAt(text, el.index),
      detail: "hand-rolled <svg> — import the glyph from @/components/ui/Icons instead",
      group: "svg",
    });
  }
}

// Rule 8b: icon sizes come from the named ICON_SIZES steps. A bare number is drift even when it
// lands on the ladder: `size={20}` reads as "this surface wanted its own size", and the next one
// copies the number instead of the step name, which is how 20 becomes 19.
function auditIconSizes(rel, text, config, findings) {
  const pattern = /<[A-Za-z0-9]*(?:Icon|Glyph)\b[^>]*?\bsize=\{(\d+)\}/g;
  for (const match of text.matchAll(pattern)) {
    const size = Number(match[1]);
    findings.push({
      rule: "icon-size-off-scale",
      file: rel,
      line: lineOf(text, match.index),
      snippet: snippetAt(text, match.index),
      detail: `size={${size}} bypasses the named ICON_SIZES steps (${config.iconSizes.join("/")})`,
      group: String(size),
    });
  }
}

/* ------------------------------------------------------------------- audit --- */

function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help")) {
    console.info(
      [
        "Usage: node scripts/design-audit.mjs [--update-budget] [--budget=rule:n] [--budget-all=n]",
        "",
        "Reads design.qa.yaml, scans the code.include globs for design-system drift, writes",
        ".design-qa/reports/design-audit.json, and gates counts against",
        ".design-qa/audit-baseline.json (exit 1 when a rule exceeds its budget).",
        `Suppress one site with a \`${SUPPRESS_MARKER} <reason>\` comment on the line or above.`,
      ].join("\n"),
    );
    return;
  }

  // A silently ignored flag is worse than a failing one: `--write-baseline` reads like it accepted
  // the current debt while leaving the committed budget untouched.
  const knownFlag = /^(--update-budget|--budget(-all)?=.+)$/;
  const unknown = args.filter((arg) => arg.startsWith("--") && !knownFlag.test(arg));
  if (unknown.length) {
    fail(
      `Unknown flag(s): ${unknown.join(", ")}. Known: --update-budget, --budget=rule:n, --budget-all=n, --help.`,
    );
  }

  const startedAt = Date.now();
  const config = loadConfig();
  const files = collectFiles(asStringList(config.doc.code.include));
  if (!files.length) fail(`No files matched code.include (${config.doc.code.include.join(", ")}).`);

  const findings = [];
  const exempt = [];
  let scanned = 0;
  let skippedTests = 0;

  for (const rel of files) {
    let text;
    try {
      text = readFileSync(path.resolve(ROOT, rel), "utf8");
    } catch (error) {
      fail(`Could not read ${rel}: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (isTestFile(rel)) {
      skippedTests += 1;
      continue;
    }
    scanned += 1;

    if (rel.endsWith(".css")) {
      auditHexColours(rel, text, config, findings);
      continue;
    }

    const elements = findElements(text);
    auditRawElements(rel, text, elements, config, findings, exempt);
    auditButtonClasses(rel, text, elements, config, findings);
    auditFields(rel, text, elements, config, findings, exempt);
    auditHexColours(rel, text, config, findings);
    auditEmptyStates(rel, text, elements, config, findings);
    auditInlineSvg(rel, text, config, findings);
    auditIconSizes(rel, text, config, findings);
  }

  const { active, suppressed } = applySuppressions(findings);
  const counts = tally(active);
  const meta = {
    scanned,
    skippedTestFiles: skippedTests,
    considered: files.length,
    elapsed: Date.now() - startedAt,
  };

  mkdirSync(path.dirname(REPORT_FILE), { recursive: true });
  writeFileSync(
    REPORT_FILE,
    `${JSON.stringify(buildReport(active, suppressed, exempt, counts, config, meta), null, 2)}\n`,
    "utf8",
  );

  printSummary(active, suppressed, exempt, counts, config, meta);
  gate(counts);
}

// `// design-audit:allow <reason>` on the offending line or the line above drops that one
// site from the count (and records it, with its reason, in the JSON report).
function applySuppressions(found) {
  const active = [];
  const suppressed = [];
  const linesByFile = new Map();

  for (const item of found) {
    let lines = linesByFile.get(item.file);
    if (!lines) {
      lines = readFileSync(path.resolve(ROOT, item.file), "utf8").split(/\r?\n/);
      linesByFile.set(item.file, lines);
    }
    const own = lines[item.line - 1] ?? "";
    const above = lines[item.line - 2] ?? "";
    const source = own.includes(SUPPRESS_MARKER) ? own : above.includes(SUPPRESS_MARKER) ? above : null;
    if (!source) {
      active.push(item);
      continue;
    }
    const reason = source
      .slice(source.indexOf(SUPPRESS_MARKER) + SUPPRESS_MARKER.length)
      .replace(/^[:\s]+/, "")
      .replace(/\*\/\s*$/, "")
      .trim();
    suppressed.push({ ...item, reason: reason || "(no reason given)" });
  }
  return { active, suppressed };
}

function tally(list) {
  const counts = {};
  for (const rule of RULES) counts[rule] = 0;
  for (const item of list) counts[item.rule] = (counts[item.rule] ?? 0) + 1;
  return counts;
}

function buildReport(active, suppressed, exempt, counts, config, meta) {
  return {
    generatedAt: new Date().toISOString(),
    config: path.basename(CONFIG_FILE),
    consideredFiles: meta.considered,
    scannedFiles: meta.scanned,
    skippedTestFiles: meta.skippedTestFiles,
    durationMs: meta.elapsed,
    approvedRawZones: config.allowedRawFiles,
    checkedTags: config.rawTags,
    allowedColorValues: config.allowedColors,
    totals: counts,
    suppressedCount: suppressed.length,
    configExemptCount: exempt.length,
    suppressions: suppressed.map(pick),
    configExemptions: exempt.map(pick),
    rules: RULES.map((rule) => ({
      rule,
      label: RULE_LABELS[rule],
      count: counts[rule],
      groups: Object.fromEntries(groupCounts(active, rule)),
      files: Object.fromEntries(fileCounts(active, rule)),
      sites: active.filter((item) => item.rule === rule).map(pick),
    })),
  };
}

function pick(item) {
  const { rule, file, line, detail, snippet, group, reason } = item;
  return { rule, file, line, group: group ?? null, detail, snippet, ...(reason ? { reason } : {}) };
}

function groupCounts(list, rule) {
  const groups = new Map();
  for (const item of list) {
    if (item.rule !== rule) continue;
    const key = item.group ?? item.file;
    groups.set(key, (groups.get(key) ?? 0) + 1);
  }
  return [...groups.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function fileCounts(list, rule) {
  const groups = new Map();
  for (const item of list) {
    if (item.rule !== rule) continue;
    groups.set(item.file, (groups.get(item.file) ?? 0) + 1);
  }
  return [...groups.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function topGroups(list, rule, limit) {
  return groupCounts(list, rule)
    .slice(0, limit)
    .map(([name, count]) => `${name}=${count}`)
    .join(", ");
}

function topFiles(list, rule, limit) {
  return fileCounts(list, rule)
    .slice(0, limit)
    .map(([name, count]) => `${name}=${count}`)
    .join(", ");
}

function printSummary(active, suppressed, exempt, counts, config, meta) {
  console.info("");
  console.info("Design system audit — local replacement for audit-components.mjs");
  console.info(
    `  ${meta.scanned} files scanned in ${meta.elapsed}ms (${meta.considered} candidates, ` +
      `${meta.skippedTestFiles} test files skipped)`,
  );
  console.info(`  approved raw zones: ${config.allowedRawFiles.join(", ")}`);
  console.info(`  checked tags: ${config.rawTags.join(", ")} + clickable <div>/<span> onClick`);

  for (const rule of RULES) {
    const sites = active.filter((item) => item.rule === rule);
    console.info("");
    console.info(`  ${String(counts[rule]).padStart(5)}  ${rule}`);
    console.info(`        ${RULE_LABELS[rule]}`);
    const groups = topGroups(sites, rule, 8);
    if (groups) console.info(`        by shape: ${groups}`);
    const files = topFiles(sites, rule, 6);
    if (files) console.info(`        hotspots: ${files}`);
    for (const site of sites.slice(0, EXAMPLES_PER_RULE)) {
      console.info(`        ${site.file}:${site.line}  ${site.detail}`);
      console.info(`          ${site.snippet}`);
    }
    if (sites.length > EXAMPLES_PER_RULE) {
      console.info(`        … ${sites.length - EXAMPLES_PER_RULE} more; every site is in the JSON report`);
    }
  }

  console.info("");
  console.info(`  suppressions in effect (${SUPPRESS_MARKER} on the line or the one above): ${suppressed.length}`);
  for (const item of suppressed.slice(0, 6)) {
    console.info(`        ${item.file}:${item.line}  ${item.rule} — ${item.reason}`);
  }
  if (suppressed.length > 6) console.info(`        … ${suppressed.length - 6} more`);
  const exemptByRule = new Map();
  for (const item of exempt) exemptByRule.set(item.rule, (exemptByRule.get(item.rule) ?? 0) + 1);
  console.info(
    `  sites covered by a design.qa.yaml exception (not counted above): ${exempt.length}` +
      (exempt.length ? ` — ${[...exemptByRule.entries()].map(([rule, n]) => `${rule}=${n}`).join(", ")}` : ""),
  );
  console.info(`  JSON report: ${toPosix(path.relative(ROOT, REPORT_FILE))}`);
}

function readBudget() {
  let budget = {};
  if (existsSync(BASELINE_FILE)) {
    try {
      budget = JSON.parse(readFileSync(BASELINE_FILE, "utf8")).counts ?? {};
    } catch {
      fail(`${toPosix(path.relative(ROOT, BASELINE_FILE))} is not valid JSON — repair it or rerun with --update-budget.`);
    }
  }

  const overrides = [];
  for (const arg of process.argv.slice(2)) {
    const match = arg.match(/^--budget(?:-all)?=(.+)$/);
    if (!match) continue;
    const all = arg.startsWith("--budget-all=");
    const value = match[1];
    if (all) {
      const num = Number(value);
      if (!Number.isFinite(num) || num < 0) fail(`--budget-all needs a non-negative number, got "${value}".`);
      for (const rule of RULES) budget[rule] = num;
      overrides.push(arg);
      continue;
    }
    const [rule, count] = value.split(/[:=]/);
    if (!RULES.includes(rule) || !Number.isFinite(Number(count)) || Number(count) < 0) {
      fail(`--budget needs rule:count, e.g. --budget=raw-interactive-element:0 (got "${value}"). Known rules: ${RULES.join(", ")}`);
    }
    budget[rule] = Number(count);
    overrides.push(arg);
  }
  return { budget, overrides, hasBaseline: existsSync(BASELINE_FILE) };
}

function gate(counts) {
  const { budget, overrides, hasBaseline } = readBudget();
  const baselinePath = toPosix(path.relative(ROOT, BASELINE_FILE));

  if (process.argv.includes("--update-budget")) {
    mkdirSync(path.dirname(BASELINE_FILE), { recursive: true });
    writeFileSync(
      BASELINE_FILE,
      `${JSON.stringify(
        {
          updatedAt: new Date().toISOString(),
          note: "Accepted debt per rule. npm run design:audit exits 1 when a rule exceeds its count here.",
          counts,
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    console.info("");
    console.info(`Budget rewritten at ${baselinePath}:`);
    console.info(`  ${RULES.map((rule) => `${rule}=${counts[rule]}`).join(" ")}`);
    console.info("New sites in any of these rules will now fail the gate.");
    process.exitCode = 0;
    return;
  }

  console.info("");
  if (!hasBaseline && overrides.length === 0) {
    console.info(`No committed budget yet (${baselinePath} is absent), so nothing is gated.`);
    console.info("Accept the current debt with: npm run design:audit -- --update-budget");
    process.exitCode = 0;
    return;
  }

  if (overrides.length > 0) console.info(`Budget overridden for this run: ${overrides.join(" ")}`);
  console.info(`Budget (from ${baselinePath}):`);
  for (const rule of RULES) {
    const limit = budget[rule];
    const status = limit === undefined ? "no budget" : counts[rule] > limit ? "OVER" : "ok";
    console.info(`    ${rule.padEnd(30)} ${String(counts[rule]).padStart(5)} / ${String(limit ?? "-").padStart(5)}  ${status}`);
  }

  const exceeded = RULES.filter((rule) => budget[rule] !== undefined && counts[rule] > budget[rule]);
  if (exceeded.length > 0) {
    console.error("");
    console.error(`design-audit: ${exceeded.length} rule(s) exceed the committed budget: ${exceeded.join(", ")}`);
    console.error(
      "Use the primitive, add a `" +
        SUPPRESS_MARKER +
        " <reason>` comment for a reviewed exception, " +
        "or lower the debt and rerun --update-budget.",
    );
    process.exitCode = 1;
    return;
  }

  console.info("");
  console.info("design-audit: within budget — no rule regressed past its accepted count.");
  process.exitCode = 0;
}

main();
