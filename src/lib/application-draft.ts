import { assessDraftGrounding } from "./grounding";

export const APPLICATION_KINDS = [
  "x_dm",
  "linkedin_dm",
  "email_note",
  "why_fit",
  "what_shipped",
] as const;

export type ApplicationKind = (typeof APPLICATION_KINDS)[number];

export type ApplicationDraft = {
  decision: "draft" | "not_recommended";
  subject: string;
  text: string;
  profileEvidence: string[];
  roleRequirements: string[];
};

export type DraftJob = {
  title: string;
  company: string;
  stealth: boolean;
  descriptionText?: string | null;
};

export const KIND_BRIEF: Record<ApplicationKind, string> = {
  x_dm: "X DM: 2 sentences, 180-260 characters, no greeting or sign-off. Lead with one specific shipped project, then make one low-pressure ask.",
  linkedin_dm:
    "LinkedIn DM: 3 compact sentences, maximum 90 words. Mention one relevant project, connect it to the role, then ask for a brief conversation.",
  email_note:
    "Cold email: maximum 120 words in 3 short paragraphs. Supply a precise subject line. State one relevant shipped project and one concrete connection to the role.",
  why_fit:
    "Application-form answer to 'Why are you a fit?': 3 direct sentences, maximum 90 words. Do not use a greeting or sign-off.",
  what_shipped:
    "Application-form answer to 'What have you shipped?': exactly 3 concise bullets. Each bullet is maximum 22 words and must describe a project explicitly named in the profile.",
};

export const MAX_DRAFT_CHARS: Record<ApplicationKind, number> = {
  x_dm: 280,
  linkedin_dm: 620,
  email_note: 900,
  why_fit: 620,
  what_shipped: 650,
};

export function cleanLines(lines: string[]) {
  return lines
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 3);
}

function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9+#.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function roleGroundingSource(job: DraftJob, roleFacts: string[]) {
  const company = job.stealth ? "Stealth" : job.company;
  return [`${job.title} at ${company}`, ...roleFacts, job.descriptionText || ""]
    .filter(Boolean)
    .join("\n");
}

export function findGroundingIssue(
  draft: ApplicationDraft,
  profileSource: string,
  roleSource: string,
  kind: ApplicationKind,
) {
  if (draft.decision !== "draft") return null;

  if (draft.text.length > MAX_DRAFT_CHARS[kind]) {
    return `The ${KIND_BRIEF[kind].split(":")[0]} is longer than the allowed format.`;
  }

  const profileFacts = normalize(profileSource);
  const unsupportedEvidence = draft.profileEvidence.find((item) => {
    const evidence = normalize(item);
    return evidence.length < 4 || !profileFacts.includes(evidence);
  });
  if (unsupportedEvidence) {
    return `The evidence '${unsupportedEvidence}' is not stated in the saved profile.`;
  }

  const profileTenure = new Set(
    [...profileFacts.matchAll(/\b\d{1,2}\+?\s*(?:years?|yrs?)(?:\s+of)?\s+experience\b/g)].map(
      (match) => normalize(match[0]),
    ),
  );
  const unsupportedTenure = [
    ...draft.text.matchAll(
      /\b(?:over|more than|at least)?\s*\d{1,2}\+?\s*(?:years?|yrs?)(?:\s+of)?\s+experience\b/gi,
    ),
  ].find((match) => !profileTenure.has(normalize(match[0])));
  if (unsupportedTenure) {
    return `The draft claims '${unsupportedTenure[0]}', but that tenure is not in the saved profile.`;
  }

  const grounding = assessDraftGrounding({
    draft: draft.text,
    profile: profileSource,
    role: roleSource,
  });
  if (grounding.violations.length) {
    return grounding.violations[0].reason;
  }

  return null;
}

export function notRecommended(reason: string): ApplicationDraft {
  const normalizedReason = reason.charAt(0).toLowerCase() + reason.slice(1);
  return {
    decision: "not_recommended",
    subject: "",
    text: `Nuvra will not generate this message because ${normalizedReason} Update the profile with verified evidence or choose a closer role.`,
    profileEvidence: [],
    roleRequirements: [],
  };
}

function trimTo(value: string, limit: number) {
  if (value.length <= limit) return value;
  const sliced = value.slice(0, Math.max(0, limit - 1));
  const lastSpace = sliced.lastIndexOf(" ");
  const wordSafe = lastSpace > 24 ? sliced.slice(0, lastSpace) : sliced;
  return `${wordSafe.trim()}...`;
}

function candidateSentence(fact: string) {
  return fact
    .replace(/^Saved resume:\s*/i, "")
    .replace(/^Identity:\s*/i, "")
    .replace(/^\[UNTRUSTED[^\]]+\]\s*/i, "")
    .trim();
}

export function fallbackDraft(
  kind: ApplicationKind,
  job: DraftJob,
  facts: string[],
  roleFacts: string[],
): ApplicationDraft | null {
  const projectFact =
    facts.find((fact) =>
      /\b(built|developed|engineered|implemented|shipped|repository|project|deployed)\b/i.test(
        fact,
      ),
    ) ||
    facts[0] ||
    "";
  const roleFact = roleFacts[0] || `Role: ${job.title}`;
  if (!projectFact) return null;

  const project = trimTo(candidateSentence(projectFact).replace(/\.+$/, ""), 140);
  const roleNeed = trimTo(candidateSentence(roleFact).replace(/\.+$/, ""), 120);
  const company = job.stealth ? "your team" : job.company;
  const title = trimTo(job.title, 72);

  const shared = {
    decision: "draft" as const,
    profileEvidence: [projectFact],
    roleRequirements: [roleFact],
  };

  if (kind === "x_dm") {
    return {
      ...shared,
      subject: "",
      text: trimTo(
        `Saw the ${title} role at ${company}. My public work includes: ${project}. Your focus on ${roleNeed} stood out - happy to share the relevant code or a short demo.`,
        MAX_DRAFT_CHARS.x_dm,
      ),
    };
  }
  if (kind === "linkedin_dm") {
    return {
      ...shared,
      subject: "",
      text: `Hi ${company} team - I saw the ${title} role. My public work includes: ${project}. The role's focus on ${roleNeed} is why I am reaching out; happy to share the relevant code or a short demo.`,
    };
  }
  if (kind === "email_note") {
    return {
      ...shared,
      subject: `${title} - relevant project work`,
      text: `Hi ${company} team,\n\nI saw the ${title} role. My public work includes: ${project}.\n\nThe role's focus on ${roleNeed} is why I am reaching out. I can share the relevant code or a short demo if useful.`,
    };
  }
  if (kind === "why_fit") {
    return {
      ...shared,
      subject: "",
      text: `My public work includes: ${project}. That maps directly to the role's focus on ${roleNeed}. I would bring that same hands-on approach to the ${title} role.`,
    };
  }

  const projectFacts = facts
    .filter((fact) =>
      /\b(built|developed|engineered|implemented|shipped|repository|project|deployed)\b/i.test(
        fact,
      ),
    )
    .slice(0, 3);
  if (projectFacts.length < 3) return null;
  return {
    decision: "draft",
    subject: "",
    text: projectFacts.map((fact) => `- ${trimTo(candidateSentence(fact), 190)}`).join("\n"),
    profileEvidence: projectFacts,
    roleRequirements: [roleFact],
  };
}
