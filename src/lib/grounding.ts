/**
 * Draft grounding. A factual sentence needs one supporting span: a single
 * sentence in the profile or the role, not a bag of words from the whole document.
 * The checker is deterministic and is expected to fail on invented claims.
 */

export type GroundingSpan = {
  source: "profile" | "role";
  start: number;
  end: number;
  text: string;
};

export type GroundedClaim = {
  text: string;
  kind: "candidate" | "role" | "either" | "none";
  ok: boolean;
  span: GroundingSpan | null;
  reason: string;
};

export type GroundingReport = {
  claims: GroundedClaim[];
  violations: Array<{ claim: string; reason: string }>;
};

const POSITIVE_VERBS = [
  "built",
  "developed",
  "engineered",
  "implemented",
  "shipped",
  "deployed",
  "led",
  "designed",
  "owned",
  "wrote",
  "created",
  "integrated",
] as const;

const IGNORE = new Set([
  "about",
  "above",
  "after",
  "again",
  "against",
  "also",
  "approach",
  "because",
  "been",
  "before",
  "being",
  "below",
  "between",
  "brief",
  "bring",
  "conversation",
  "could",
  "demo",
  "directly",
  "does",
  "doing",
  "done",
  "during",
  "each",
  "else",
  "even",
  "every",
  "focus",
  "from",
  "hands",
  "happy",
  "have",
  "having",
  "hello",
  "here",
  "include",
  "includes",
  "into",
  "just",
  "maps",
  "more",
  "most",
  "much",
  "only",
  "onto",
  "open",
  "opening",
  "other",
  "over",
  "please",
  "public",
  "reach",
  "reaching",
  "relevant",
  "role",
  "roles",
  "same",
  "share",
  "short",
  "some",
  "stood",
  "such",
  "team",
  "than",
  "that",
  "their",
  "them",
  "then",
  "there",
  "these",
  "they",
  "this",
  "those",
  "through",
  "under",
  "useful",
  "using",
  "very",
  "were",
  "what",
  "when",
  "where",
  "which",
  "while",
  "with",
  "within",
  "without",
  "work",
  "would",
  "your",
  "yours",
]);

function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9+#.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function rawTokens(value: string) {
  return normalize(value)
    .split(" ")
    .map((token) => token.replace(/^[.+#]+|[.+#]+$/g, ""))
    .filter(Boolean);
}

function contentTokens(value: string) {
  return [...new Set(rawTokens(value).filter((token) => token.length >= 4 && !IGNORE.has(token)))];
}

function numbersIn(value: string) {
  return [...value.matchAll(/\d+(?:\.\d+)?/g)].map((match) => match[0]);
}

function hasToken(text: string, token: string) {
  return rawTokens(text).includes(token);
}

function positiveVerbs(sentence: string) {
  return POSITIVE_VERBS.filter((verb) => {
    if (!new RegExp(`\\b${verb}\\b`, "i").test(sentence)) return false;
    return !new RegExp(`\\b(?:not|never|no|without)\\b(?:\\W+\\w+){0,6}\\W+${verb}\\b`, "i").test(
      sentence,
    );
  });
}

function isAsk(sentence: string) {
  return (
    /\b(happy to|reaching out|share the|short demo|if useful|brief conversation)\b/i.test(
      sentence,
    ) && positiveVerbs(sentence).length === 0
  );
}

function stripAskTail(sentence: string) {
  const [head] = sentence.split(/\s+-\s+|\s+\u2014\s+|;\s*(?=happy\b|i can share\b)/i);
  return (head || sentence).trim();
}

type Kind = "candidate" | "role" | "either" | "none";

function classify(sentence: string): Kind {
  const verbs = positiveVerbs(sentence);
  const tokens = contentTokens(sentence);
  const roleCue = /\b(role|posting|opening|focus|hiring)\b/i.test(sentence);
  const firstPerson = /\b(i|i'm|i've|i’ve|my|our)\b/i.test(sentence);
  const claimsWork = /\bwork includes\b/i.test(sentence);
  if (isAsk(sentence) && !roleCue) return "none";
  if (!verbs.length && !tokens.length) return "none";
  if ((claimsWork || (firstPerson && verbs.length)) && !roleCue) return "candidate";
  if (verbs.length && !roleCue) return "candidate";
  if (roleCue) return "role";
  if (firstPerson) return "candidate";
  return "either";
}

function sourceSpans(text: string) {
  const spans: Array<{ text: string; start: number; end: number }> = [];
  const pattern = /[^.!?\n]+[.!?]?/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    const raw = match[0].trim();
    if (!raw) continue;
    spans.push({ text: raw, start: match.index, end: match.index + match[0].length });
  }
  if (!spans.length && text.trim()) spans.push({ text: text.trim(), start: 0, end: text.length });
  return spans;
}

function spanSupports(sentence: string, span: string, verbs: readonly string[]) {
  const tokens = contentTokens(sentence);
  if (!tokens.length && !verbs.length && !numbersIn(sentence).length) return false;
  if (!tokens.every((token) => hasToken(span, token))) return false;
  if (!numbersIn(sentence).every((value) => numbersIn(span).includes(value))) return false;
  for (const verb of verbs) {
    if (!new RegExp(`\\b${verb}\\b`, "i").test(span)) return false;
    if (
      new RegExp(`\\b(?:not|never|no|without)\\b(?:\\W+\\w+){0,6}\\W+${verb}\\b`, "i").test(span)
    ) {
      return false;
    }
  }
  return true;
}

function findSpan(
  sentence: string,
  sourceName: "profile" | "role",
  source: string,
  verbs: readonly string[],
): GroundingSpan | null {
  for (const span of sourceSpans(source)) {
    if (spanSupports(sentence, span.text, verbs)) {
      return { source: sourceName, start: span.start, end: span.end, text: span.text };
    }
  }
  const trimmed = sentence.replace(/(?:\.\.\.|…)+\s*$/, "").trim();
  if (trimmed.length >= 24 && trimmed !== sentence.trim()) {
    for (const span of sourceSpans(source)) {
      if (
        normalize(span.text).includes(normalize(trimmed)) &&
        spanSupports(trimmed, span.text, verbs)
      ) {
        return { source: sourceName, start: span.start, end: span.end, text: span.text };
      }
    }
  }
  return null;
}

function draftSentences(draft: string) {
  return draft
    .split(/\n+/)
    .flatMap((line) => line.replace(/^[-*]\s*/, "").split(/(?<=[.!?])\s+/))
    .map((sentence) => stripAskTail(sentence.trim()))
    .filter((sentence) => sentence.length > 0);
}

function pieces(sentence: string) {
  const parts = sentence
    .split(/(?=\b(?:the role|this role|your focus|the posting|the opening)\b)/i)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length ? parts : [sentence];
}

export function assessDraftGrounding(input: {
  draft: string;
  profile: string;
  role: string;
}): GroundingReport {
  const claims: GroundedClaim[] = [];
  for (const sentence of draftSentences(input.draft)) {
    for (const piece of pieces(sentence)) {
      const kind = classify(piece);
      if (kind === "none") {
        claims.push({ text: piece, kind, ok: true, span: null, reason: "No factual payload." });
        continue;
      }
      const verbs = kind === "candidate" ? positiveVerbs(piece) : [];
      const profileSpan = findSpan(piece, "profile", input.profile, verbs);
      const roleSpan = findSpan(piece, "role", input.role, []);
      let span: GroundingSpan | null = null;
      let ok = false;
      let reason = "";
      if (kind === "candidate") {
        span = profileSpan;
        ok = Boolean(span);
        reason = ok
          ? "Supported by one profile sentence."
          : "Candidate claim has no supporting profile sentence. A role posting is not candidate evidence.";
      } else if (kind === "role") {
        span = roleSpan;
        ok = Boolean(span);
        reason = ok
          ? "Supported by one role sentence."
          : "Role claim has no supporting sentence in the role text.";
      } else {
        span = profileSpan || roleSpan;
        ok = Boolean(span);
        reason = ok
          ? `Supported by one ${span?.source} sentence.`
          : "Factual sentence matches neither a profile sentence nor a role sentence.";
      }
      claims.push({ text: piece, kind, ok, span, reason });
    }
  }
  return {
    claims,
    violations: claims
      .filter((claim) => !claim.ok)
      .map((claim) => ({
        claim: claim.text,
        reason: claim.reason,
      })),
  };
}
