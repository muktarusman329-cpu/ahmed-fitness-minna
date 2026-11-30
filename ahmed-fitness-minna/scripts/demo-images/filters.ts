import type { ImageSlot, Provider } from "./shared";

const aiPatterns = [
  /\bai\b/i,
  /\ba\.i\./i,
  /artificial intelligence/i,
  /midjourney/i,
  /dall[ -]?e/i,
  /stable diffusion/i,
  /generative/i,
  /\bgenerated\b/i,
  /3d render/i,
  /\brendered\b/i,
  /\billustration\b/i,
  /digital art/i,
  /concept art/i,
];

const minorPatterns = [
  /\bchild\b/i,
  /\bchildren\b/i,
  /\bkid\b/i,
  /\bkids\b/i,
  /\bbaby\b/i,
  /\btoddler\b/i,
  /\binfant\b/i,
  /\bboy\b/i,
  /\bboys\b/i,
  /\bgirl\b/i,
  /\bgirls\b/i,
  /\bteen\b/i,
  /\bteens\b/i,
  /\bteenager\b/i,
  /\bschool\b/i,
  /\bpupil\b/i,
  /\bminor\b/i,
  /\byouth\b/i,
  /\bfamily\b/i,
];

const revealingPatterns = [
  /\bnude\b/i,
  /\bnaked\b/i,
  /\blingerie\b/i,
  /\bunderwear\b/i,
  /\bpanties\b/i,
  /\bbikini\b/i,
  /\bswimsuit\b/i,
  /\bswimwear\b/i,
  /\btopless\b/i,
  /\berotic\b/i,
  /\bsensual\b/i,
  /\bsexy\b/i,
  /\bcleavage\b/i,
  /\bbra\b/i,
  /\bshirtless\b/i,
  /\bbare chest\b/i,
];

const markPatterns = [
  /\blogo\b/i,
  /\bwatermark\b/i,
  /\btext overlay\b/i,
  /\blettering\b/i,
  /\bsignage\b/i,
  /\btrademark\b/i,
  /\bbrand\b/i,
  /\badvertisement\b/i,
  /\bposter\b/i,
  /\bnike\b/i,
  /\badidas\b/i,
  /\bpuma\b/i,
  /\breebok\b/i,
  /\bunder armour\b/i,
  /\bcrossfit\b/i,
  /\bgymshark\b/i,
  /\blululemon\b/i,
];

const qualityPatterns = [
  /\bblurry\b/i,
  /\bblurred\b/i,
  /\blow quality\b/i,
  /\bgrainy\b/i,
  /\bnoisy\b/i,
  /\bpixelated\b/i,
  /\boverexposed\b/i,
  /\bunderexposed\b/i,
];

const africanPatterns = [
  /\bafrican\b/i,
  /\bafro\b/i,
  /\bblack\b/i,
  /\bnigerian?\b/i,
  /\bghana(ian)?\b/i,
  /\bkenyan?\b/i,
  /\bsouth african\b/i,
  /\bebony\b/i,
  /\bmelanin\b/i,
  /\bdark[- ]skinned\b/i,
];

const modestPatterns = [
  /\bhijab\b/i,
  /\bheadwrap\b/i,
  /\bmodest\b/i,
  /\blong[- ]sleeve/i,
  /\bleggings\b/i,
  /\btracksuit\b/i,
  /\bcovered\b/i,
];

const peoplePatterns = [
  /\bman\b/i,
  /\bwoman\b/i,
  /\bmen\b/i,
  /\bwomen\b/i,
  /\bperson\b/i,
  /\bpeople\b/i,
  /\bathlete\b/i,
  /\btrainer\b/i,
  /\bcoach\b/i,
  /\bclient\b/i,
  /\bmember\b/i,
  /\blifter\b/i,
  /\bworkout\b/i,
  /\btraining\b/i,
  /\blifting\b/i,
  /\byoga\b/i,
  /\bboxing\b/i,
];

const equipmentPatterns = [
  /\bbarbell\b/i,
  /\bdumbbell/i,
  /\bkettlebell/i,
  /\bweight plate/i,
  /\bplates\b/i,
  /\brack\b/i,
  /\btreadmill\b/i,
  /\brower\b/i,
  /\browing machine\b/i,
  /\bbike\b/i,
  /\bmachine\b/i,
  /\bequipment\b/i,
  /\bweights\b/i,
  /\bempty gym\b/i,
  /\bgym interior\b/i,
  /\bgym floor\b/i,
];

const darkPatterns = [
  /\bdark\b/i,
  /\bmoody\b/i,
  /\bdim\b/i,
  /\bneon\b/i,
  /\bindoor\b/i,
  /\bindustrial\b/i,
];

function matches(patterns: RegExp[], text: string): string[] {
  return patterns.filter((pattern) => pattern.test(text)).map((pattern) => pattern.source);
}

export type Inspection = {
  reasons: string[];
  signals: string[];
  score: number;
  aiStatus: "unverified";
};

export function inspectCandidate(input: {
  slot: ImageSlot;
  alt: string;
  tags: string[];
  width: number;
  height: number;
  availableLongEdge: number;
  provider: Provider;
}): Inspection {
  const text = [input.alt, ...input.tags].join(" \n ");
  const reasons: string[] = [];
  const signals: string[] = [];

  if (matches(aiPatterns, text).length > 0) reasons.push("ai-generated signal in API text");
  if (matches(minorPatterns, text).length > 0) reasons.push("possible minor in API text");
  if (matches(revealingPatterns, text).length > 0) reasons.push("revealing or suggestive in API text");
  if (matches(markPatterns, text).length > 0) reasons.push("logo, watermark or brand signal in API text");
  if (matches(qualityPatterns, text).length > 0) reasons.push("quality signal in API text");

  if (input.availableLongEdge < input.slot.minSourceLongEdge) {
    reasons.push(
      `available long edge ${input.availableLongEdge}px is below ${input.slot.minSourceLongEdge}px`,
    );
  }

  let score = 0;

  if (input.slot.subject === "people") {
    if (matches(peoplePatterns, text).length > 0) {
      score += 20;
      signals.push("people");
    }
    if (matches(africanPatterns, text).length > 0) {
      score += 50;
      signals.push("african-subject-signal");
    }
    if (matches(modestPatterns, text).length > 0) {
      score += 10;
      signals.push("modest-clothing-signal");
    }
  } else {
    if (matches(equipmentPatterns, text).length > 0) {
      score += 30;
      signals.push("equipment");
    }
    if (/\bempty gym\b|\bgym interior\b|\bgym floor\b/i.test(text)) {
      score += 15;
      signals.push("empty-gym");
    }
    if (matches(peoplePatterns, text).length > 0) {
      score -= 5;
      signals.push("people-present");
    }
  }

  if (matches(darkPatterns, text).length > 0) {
    score += 8;
    signals.push("dark-or-moody");
  }

  const slotRatio = input.slot.width / input.slot.height;
  const sourceRatio = input.width / input.height;
  const ratioDelta = Math.abs(slotRatio - sourceRatio) / slotRatio;
  score += Math.max(0, 10 - ratioDelta * 10);

  if (input.provider === "pixabay") {
    signals.push("pixabay-ai-labelling-unverified");
  } else if (input.provider === "pexels") {
    signals.push("pexels-ai-status-unavailable");
  } else if (input.provider === "openverse") {
    signals.push("openverse-ai-status-unavailable");
  } else {
    signals.push("manual-source-ai-unverified");
  }

  return { reasons, signals, score: Math.round(score * 10) / 10, aiStatus: "unverified" };
}
