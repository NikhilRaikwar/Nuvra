import type { FitDataset, FitRole } from "../../src/lib/fit-dataset";

/**
 * SYNTHETIC author-labeled fit set. People, companies, and roles are fictional.
 * Grades were assigned by the dataset author using the rubric below.
 * Do not describe these labels as human-audited live Speedrun judgments.
 * The rubric is not part of the model prompt.
 */

const RUBRIC =
  "Author rubric, applied by the dataset author to synthetic profiles. It is not shown to the model. " +
  "3 Apply Now: the role's core stack is present as shipped work, and the role does not require seniority the profile lacks. " +
  "2 Build Proof First: real shipped overlap, plus one material gap such as a missing core skill or a years or seniority gate. " +
  "1 Build Proof First: some true overlap, but the role's core work is missing. " +
  "0 Skip: a different function, or keyword overlap that is not shipped engineering evidence.";

function role(
  fields: Pick<FitRole, "id" | "title" | "company" | "seniority" | "descriptionText"> &
    Partial<Pick<FitRole, "function">>,
): FitRole {
  return {
    id: fields.id,
    title: fields.title,
    company: fields.company,
    companySlug: fields.company.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    companyUrl: `https://${fields.company.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.example`,
    canonicalUrl: `https://example.test/jobs/${fields.id}`,
    location: "Remote",
    workplaceType: "Remote",
    employmentType: "Full-time",
    function: fields.function || "Engineering",
    seniority: fields.seniority,
    remote: true,
    compensation: "Not listed",
    scope: "synthetic",
    publishedAt: "2026-01-15",
    stealth: false,
    status: "open",
    descriptionText: fields.descriptionText,
  };
}

const roles: FitRole[] = [
  role({
    id: "syn-ai-senior",
    title: "Senior AI Engineer",
    company: "Northwind Agents",
    seniority: "Senior",
    descriptionText:
      "We need a Senior AI Engineer. Requirements: 4+ years of software engineering. Deep experience with Python, TypeScript, LLM agent systems, RAG, retrieval pipelines, prompt engineering, and Postgres. You will design multi-step tool-calling agents.",
  }),
  role({
    id: "syn-ai-junior",
    title: "Junior AI Application Engineer",
    company: "Prompt Ferry",
    seniority: "Junior",
    descriptionText:
      "Junior AI Application Engineer. This is an early AI engineer role integrating LLM and RAG pipelines into web applications. The stack is Python, TypeScript, React, and prompt evaluation.",
  }),
  role({
    id: "syn-fs",
    title: "Full Stack Engineer",
    company: "Harbor Kit",
    seniority: "Mid",
    descriptionText:
      "Full Stack Engineer. Stack: React, TypeScript, Node.js, and Postgres. You will own product features from API design to the interface.",
  }),
  role({
    id: "syn-be",
    title: "Backend Platform Engineer",
    company: "Relay Foundry",
    seniority: "Mid",
    descriptionText:
      "Backend Platform Engineer. Build distributed backend services. Experience with Go, Python, Postgres, distributed caching, and API integrations.",
  }),
  role({
    id: "syn-fe",
    title: "Frontend UI Engineer",
    company: "Lattice UI",
    seniority: "Mid",
    descriptionText:
      "Frontend UI Engineer. The work is React, TypeScript, Tailwind, and accessibility standards.",
  }),
  role({
    id: "syn-web3",
    title: "Smart Contract Engineer",
    company: "Cedar Chain",
    seniority: "Mid",
    descriptionText:
      "Smart Contract Engineer. Design onchain smart contracts. Requirements: Solidity, smart contract security, and automated contract testing.",
  }),
  role({
    id: "syn-fde",
    title: "Forward Deployed Engineer",
    company: "Fieldline",
    seniority: "Mid",
    descriptionText:
      "Forward Deployed Engineer. Customer deployment workflows and integration engineering. Hands-on Python, API development, and client communication.",
  }),
  role({
    id: "syn-devrel",
    title: "Developer Relations Advocate",
    company: "Docs North",
    seniority: "Mid",
    function: "Developer Relations",
    descriptionText:
      "Developer Relations Advocate. Create developer documentation, sample repositories, and community guides.",
  }),
];

type Grade = 0 | 1 | 2 | 3;

function judgments(
  rows: Array<[string, Grade, string]>,
): FitDataset["profiles"][number]["judgments"] {
  return rows.map(([roleId, grade, note]) => ({
    roleId,
    grade,
    verdict: grade === 3 ? "Apply Now" : grade === 0 ? "Skip" : "Build Proof First",
    note,
  }));
}

export const labeledDataset: FitDataset = {
  id: "nuvra-fit-v1",
  synthetic: true,
  labelSource: "author",
  rubric: RUBRIC,
  roles,
  profiles: [
    {
      id: "p-newgrad-ai",
      synthetic: true,
      note: "Fictional new grad. Shipped a small agent demo and a RAG notebook. No tenure.",
      profile: {
        identity: "New-grad builder shipping small LLM demos",
        githubUrl: "https://github.com/synthetic-newgrad-ai",
        portfolioUrl: "https://synthetic-newgrad-ai.example",
        resumeText:
          "Graduated in 2026. Built and deployed a TypeScript agent demo and a Python RAG evaluation notebook over public docs. Course projects used React, Postgres, and prompt checks. No full-time engineering role yet.",
        targetRoles: ["AI Engineer", "Full Stack"],
      },
      judgments: judgments([
        [
          "syn-ai-junior",
          3,
          "Shipped RAG, Python, TypeScript, and React against a junior AI role with no years gate.",
        ],
        [
          "syn-ai-senior",
          2,
          "The same skills match, but the role requires 4+ years and Senior seniority.",
        ],
        [
          "syn-fs",
          2,
          "React, TypeScript, and Postgres are real course work. Node ownership is missing.",
        ],
        [
          "syn-be",
          1,
          "Python and Postgres overlap a Go distributed-systems role. The core stack is missing.",
        ],
        [
          "syn-fe",
          1,
          "React and TypeScript exist, but the shipped work is not interface engineering.",
        ],
        ["syn-web3", 0, "No Solidity, smart contract, or onchain evidence."],
        ["syn-fde", 1, "Python overlaps. There is no customer deployment or integration work."],
        ["syn-devrel", 0, "No documentation, sample-repo, or community evidence."],
      ]),
    },
    {
      id: "p-solidity",
      synthetic: true,
      note: "Fictional contract builder. Shipped Solidity and an onchain escrow. No web or ML work.",
      profile: {
        identity: "Smart contract builder",
        githubUrl: "https://github.com/synthetic-solidity",
        portfolioUrl: "https://synthetic-solidity.example",
        resumeText:
          "Built and deployed two Solidity smart contracts with Foundry tests and an onchain escrow. No machine learning and no React production app.",
        targetRoles: ["Web3"],
      },
      judgments: judgments([
        ["syn-ai-senior", 0, "No Python, LLM, RAG, or TypeScript evidence."],
        ["syn-ai-junior", 0, "No LLM application evidence."],
        ["syn-fs", 0, "No React, TypeScript, Node, or Postgres evidence."],
        ["syn-be", 0, "No Go, Python service, or distributed backend evidence."],
        ["syn-fe", 0, "No interface engineering evidence."],
        [
          "syn-web3",
          3,
          "Shipped Solidity smart contracts and an onchain escrow for a mid-level role.",
        ],
        ["syn-fde", 0, "No customer deployment or Python API evidence."],
        ["syn-devrel", 0, "No developer-relations evidence."],
      ]),
    },
    {
      id: "p-frontend",
      synthetic: true,
      note: "Fictional mid-level UI engineer. Three years of React. No backend or LLM work.",
      profile: {
        identity: "Interface engineer",
        githubUrl: "https://github.com/synthetic-frontend",
        portfolioUrl: "https://synthetic-frontend.example",
        resumeText:
          "3 years building React and TypeScript interfaces. Shipped an accessible design system with Tailwind and keyboard support. No backend, database, or LLM work.",
        targetRoles: ["Frontend"],
      },
      judgments: judgments([
        [
          "syn-ai-senior",
          1,
          "TypeScript overlaps a senior AI role whose core is LLM and RAG, which are absent.",
        ],
        ["syn-ai-junior", 1, "React and TypeScript overlap a role whose core is LLM and RAG."],
        ["syn-fs", 2, "React and TypeScript are shipped. Node and Postgres are not."],
        ["syn-be", 0, "No Go, Python, Postgres, or distributed-systems evidence."],
        [
          "syn-fe",
          3,
          "Shipped React, TypeScript, Tailwind, and accessibility, with tenure the mid-level role does not gate past.",
        ],
        ["syn-web3", 0, "No smart-contract evidence."],
        ["syn-fde", 0, "No deployment or Python integration evidence."],
        ["syn-devrel", 0, "A design system is not developer documentation or community work."],
      ]),
    },
    {
      id: "p-backend",
      synthetic: true,
      note: "Fictional senior-leaning backend engineer. Go and Postgres. No UI or LLM apps.",
      profile: {
        identity: "Backend platform engineer",
        githubUrl: "https://github.com/synthetic-backend",
        portfolioUrl: "https://synthetic-backend.example",
        resumeText:
          "6 years of backend platform engineering. Built and deployed distributed services in Go with Postgres, caching, and API integrations. No frontend and no LLM applications.",
        targetRoles: ["Backend"],
      },
      judgments: judgments([
        ["syn-ai-senior", 1, "Postgres overlaps. Python, LLM agents, and RAG are absent."],
        ["syn-ai-junior", 0, "No Python, TypeScript, React, or RAG evidence."],
        ["syn-fs", 1, "Postgres and API work overlap a React and Node role."],
        ["syn-be", 3, "Shipped Go, Postgres, caching, and API integrations for this backend role."],
        ["syn-fe", 0, "No React or interface evidence."],
        ["syn-web3", 0, "No Solidity or onchain evidence."],
        [
          "syn-fde",
          1,
          "API integrations are adjacent. Python and customer deployment are missing.",
        ],
        ["syn-devrel", 0, "No documentation or community evidence."],
      ]),
    },
    {
      id: "p-keyword-trap",
      synthetic: true,
      note: "Fictional support associate. Python scripts and the word agents are not shipped engineering.",
      profile: {
        identity: "Customer success associate interested in AI",
        githubUrl: "https://github.com/synthetic-keyword-trap",
        portfolioUrl: "https://synthetic-keyword-trap.example",
        resumeText:
          "I support a customer success team. I use Python scripts to update a spreadsheet. Our support agents answer tickets. I am interested in AI tools. I have not built or shipped software.",
        targetRoles: ["AI Engineer"],
      },
      judgments: judgments([
        [
          "syn-ai-senior",
          0,
          "Python and the word AI are not shipped LLM engineering, and the negation says no software was shipped.",
        ],
        ["syn-ai-junior", 0, "A spreadsheet script is not a junior AI application portfolio."],
        ["syn-fs", 0, "No React, TypeScript, Node, or Postgres evidence."],
        ["syn-be", 0, "No backend service evidence."],
        ["syn-fe", 0, "No interface evidence."],
        ["syn-web3", 0, "No smart-contract evidence."],
        ["syn-fde", 0, "Support work is not forward-deployed engineering."],
        ["syn-devrel", 0, "No developer-relations evidence."],
      ]),
    },
    {
      id: "p-fde",
      synthetic: true,
      note: "Fictional forward deployed engineer. Python APIs and customer deployments. No UI or Solidity.",
      profile: {
        identity: "Forward deployed engineer",
        githubUrl: "https://github.com/synthetic-fde",
        portfolioUrl: "https://synthetic-fde.example",
        resumeText:
          "3 years as a forward deployed engineer. Built and deployed customer deployment workflows and Python APIs for enterprise integrations. No Solidity and no frontend.",
        targetRoles: ["FDE", "Backend"],
      },
      judgments: judgments([
        [
          "syn-ai-senior",
          1,
          "Python overlaps a senior AI role. LLM, RAG, and the 4+ year gate are missing.",
        ],
        ["syn-ai-junior", 1, "Python overlaps. LLM application work is missing."],
        [
          "syn-fs",
          1,
          "API work is adjacent to a React and Node role. The core interface stack is missing.",
        ],
        ["syn-be", 2, "Python and API integrations are real. Go and distributed systems are not."],
        ["syn-fe", 0, "The profile says there is no frontend work."],
        ["syn-web3", 0, "The profile says there is no Solidity."],
        ["syn-fde", 3, "Shipped customer deployment workflows and Python APIs for this role."],
        ["syn-devrel", 0, "Customer integrations are not developer relations."],
      ]),
    },
    {
      id: "p-devrel",
      synthetic: true,
      note: "Fictional advocate. Docs, sample repositories, and a docs site. No production backend or models.",
      profile: {
        identity: "Developer advocate",
        githubUrl: "https://github.com/synthetic-devrel",
        portfolioUrl: "https://synthetic-devrel.example",
        resumeText:
          "2 years writing developer documentation, sample repositories, and community guides. Built a small docs site. No production backend and no model training.",
        targetRoles: ["DevRel"],
      },
      judgments: judgments([
        ["syn-ai-senior", 0, "No LLM, Python, or Postgres engineering evidence."],
        ["syn-ai-junior", 0, "No LLM application evidence."],
        ["syn-fs", 0, "A docs site is not a React, Node, and Postgres product."],
        ["syn-be", 0, "The profile says there is no production backend."],
        ["syn-fe", 0, "A docs site does not show React, TypeScript, or Tailwind evidence."],
        ["syn-web3", 0, "No smart-contract evidence."],
        ["syn-fde", 0, "No customer deployment evidence."],
        [
          "syn-devrel",
          3,
          "Shipped documentation, sample repositories, and community guides for this role.",
        ],
      ]),
    },
  ],
};
