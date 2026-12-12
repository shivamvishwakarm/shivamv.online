import {
  computeQualityScore,
  type EvaluationOutput,
} from "./schema";

const TOPIC_KEYWORDS: Array<{ topic: string; keywords: RegExp }> = [
  {
    topic: "Distributed Systems",
    keywords:
      /\b(consensus|raft|paxos|partition|replication|sharding|quorum|distributed|consistency|leader election|clock skew)\b/i,
  },
  {
    topic: "Databases",
    keywords:
      /\b(database|postgres|postgresql|sqlite|mysql|lsm|b-tree|wal|write-ahead|mvcc|transaction|index|query planner|storage engine)\b/i,
  },
  {
    topic: "System Design",
    keywords:
      /\b(architecture|rate limit|load balanc|backpressure|idempoten|circuit breaker|cache|caching|queue|scalability)\b/i,
  },
  {
    topic: "Cloud Infrastructure",
    keywords:
      /\b(cloudflare|aws|gcp|azure|serverless|edge|worker|container|kubernetes|docker|terraform|cdn|vpc)\b/i,
  },
  {
    topic: "AI Engineering",
    keywords:
      /\b(llm|transformer|inference|embedding|rag|fine-tun|token|attention|neural|machine learning|ai agent)\b/i,
  },
  {
    topic: "Observability",
    keywords:
      /\b(telemetry|tracing|opentelemetry|prometheus|metrics|logging|latency|p99|profiling|flamegraph)\b/i,
  },
  {
    topic: "Networking",
    keywords:
      /\b(tcp|udp|quic|http\/3|tls|dns|bgp|anycast|proxy|grpc|websocket)\b/i,
  },
  {
    topic: "Software Architecture",
    keywords:
      /\b(refactor|modular|monolith|microservice|event-driven|domain-driven|hexagonal|api design|type system)\b/i,
  },
];

const TECH_KEYWORDS: Array<{ tech: string; keywords: RegExp }> = [
  { tech: "Go", keywords: /\b(golang|go\s+runtime|goroutine)\b/i },
  { tech: "TypeScript", keywords: /\btypescript\b/i },
  { tech: "React", keywords: /\breact\b/i },
  { tech: "Next.js", keywords: /\bnext\.?js\b/i },
  { tech: "Node.js", keywords: /\bnode\.?js\b/i },
  { tech: "PostgreSQL", keywords: /\b(postgres|postgresql)\b/i },
  { tech: "SQLite", keywords: /\bsqlite\b/i },
  { tech: "Kafka", keywords: /\bkafka\b/i },
  { tech: "Kubernetes", keywords: /\b(kubernetes|k8s)\b/i },
  { tech: "Cloudflare", keywords: /\bcloudflare\b/i },
  { tech: "AWS", keywords: /\baws\b/i },
  { tech: "Docker", keywords: /\bdocker\b/i },
  { tech: "Redis", keywords: /\bredis\b/i },
  { tech: "Rust", keywords: /\brust\b/i },
  { tech: "Python", keywords: /\bpython\b/i },
];

export interface HeuristicInput {
  title: string;
  description: string | null;
  content: string;
  wordCount: number;
  publishedAt: string | null;
  sourceCredibility: number;
  sourceCategory: string;
}

/**
 * Deterministic rule-based fallback evaluator.
 * Used when Cloudflare Workers AI is unavailable or daily neuron quota is exhausted.
 */
export function evaluateHeuristic(input: HeuristicInput): {
  output: EvaluationOutput;
  qualityScore: number;
} {
  const combined = `${input.title}\n${input.description ?? ""}\n${input.content}`;

  const matchedTopics = TOPIC_KEYWORDS.filter((t) =>
    t.keywords.test(combined)
  ).map((t) => t.topic);
  if (matchedTopics.length === 0) {
    matchedTopics.push(input.sourceCategory || "Software Engineering");
  }

  const matchedTechs = TECH_KEYWORDS.filter((t) =>
    t.keywords.test(combined)
  ).map((t) => t.tech);

  const hasImplementationSignals =
    /\b(benchmark|latency|throughput|trade-?off|implementation|algorithm|schema|migration|p99|memory|cpu)\b/i.test(
      combined
    );

  const technicalDepth = Math.min(
    5,
    Math.max(
      2,
      (input.wordCount >= 1200 ? 4 : input.wordCount >= 600 ? 3 : 2) +
        (hasImplementationSignals ? 1 : 0)
    )
  );
  const educationalValue = Math.min(
    5,
    Math.max(2, input.wordCount >= 800 ? 4 : 3)
  );
  const practicalApplicability = hasImplementationSignals ? 4 : 3;
  const originality = input.sourceCredibility >= 5 ? 4 : 3;
  const sourceCredibility = Math.min(5, Math.max(1, input.sourceCredibility));

  const isResearch = /\b(paper|arxiv|theorem|proof|evaluation|ablation)\b/i.test(
    input.title
  );
  const isTutorial = /\b(how to|guide|tutorial|step-by-step|getting started)\b/i.test(
    input.title
  );
  const isAnnouncement = /\b(announcing|introducing|release|v\d+\.\d+)\b/i.test(
    input.title
  );

  const contentType = isResearch
    ? "research_paper"
    : isTutorial
      ? "technical_tutorial"
      : isAnnouncement
        ? "product_announcement"
        : hasImplementationSignals
          ? "architecture_deep_dive"
          : "engineering_case_study";

  const difficulty = isResearch
    ? "research_level"
    : technicalDepth >= 4
      ? "advanced"
      : "intermediate";

  const lifespan = isAnnouncement ? "time_sensitive" : "evergreen";

  const snippet =
    input.description ||
    input.content.slice(0, 260).replace(/\s+/g, " ").trim();

  const output: EvaluationOutput = {
    technicalDepth,
    educationalValue,
    practicalApplicability,
    originality,
    sourceCredibility,
    contentType,
    difficulty,
    lifespan,
    topics: matchedTopics.slice(0, 5),
    technologies: matchedTechs.slice(0, 8),
    problemStatement: `Addresses ${matchedTopics[0]} engineering challenges in "${input.title}".`,
    technicalApproach: `Deterministic heuristic analysis based on ${input.wordCount} words and detected technical signals.`,
    architectureOverview: hasImplementationSignals
      ? "Contains implementation, performance, or architectural trade-off discussion."
      : "",
    tradeOffs: hasImplementationSignals
      ? "Discusses system trade-offs and operational constraints."
      : "",
    keyConcepts: matchedTopics.slice(0, 4),
    learningOutcomes: [
      `Understand ${matchedTopics[0]} concepts covered in "${input.title}".`,
    ],
    summary: snippet || `Technical article: ${input.title}`,
    whyItMatters: `Published by a credibility-${sourceCredibility}/5 source in ${input.sourceCategory}.`,
    potentialOutdatedness:
      lifespan === "time_sensitive"
        ? "May contain version- or release-specific details."
        : "",
    evaluationExplanation: `Heuristic evaluation (AI unavailable/quota-capped): depth=${technicalDepth}/5, words=${input.wordCount}, topics=${matchedTopics.join(", ")}.`,
  };

  const qualityScore = computeQualityScore(output);
  return { output, qualityScore };
}
