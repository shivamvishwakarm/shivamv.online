export interface CandidateForScoring {
  articleId: string;
  sourceId: string;
  sourceName: string;
  title: string;
  publishedAt: string | null;
  discoveredAt: string;
  contentType: string | null;
  difficulty: string | null;
  lifespan: string | null;
  qualityScore: number;
  summary: string;
  topics: string[];
  technologies: string[];
  feedbackTypes: string[];
  readingStatus: string | null;
  bookmarked: boolean;
}

export interface ScoringContext {
  topicScores: Map<string, number>;
  techScores: Map<string, number>;
  learningGoals: string[];
  preferredDifficulty: string;
  nowMs: number;
}

export interface ScoredCandidate {
  candidate: CandidateForScoring;
  qualityScore: number;
  relevanceScore: number;
  freshnessScore: number;
  diversityScore: number;
  finalScore: number;
  reason: string;
}

function clamp100(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val * 100) / 100));
}

export function computeTemporalUsefulness(
  lifespan: string | null,
  contentType: string | null,
  publishedAt: string | null,
  nowMs: number
): number {
  if (!publishedAt) {
    return lifespan === "evergreen" ? 80 : 60;
  }

  const ageDays = Math.max(0, (nowMs - Date.parse(publishedAt)) / 86_400_000);

  if (lifespan === "evergreen" || contentType === "architecture_deep_dive") {
    // Historical engineering deep dives receive little to no age penalty.
    return ageDays <= 30 ? 92 : ageDays <= 365 ? 85 : 80;
  }

  if (
    lifespan === "time_sensitive" ||
    contentType === "product_announcement"
  ) {
    if (ageDays <= 7) return 96;
    if (ageDays <= 30) return 75;
    if (ageDays <= 90) return 45;
    return 20;
  }

  // version_dependent or default
  if (ageDays <= 30) return 90;
  if (ageDays <= 180) return 75;
  if (ageDays <= 730) return 55;
  return 35;
}

export function computePersonalRelevance(
  candidate: CandidateForScoring,
  ctx: ScoringContext
): { score: number; matchedTopics: string[]; matchedTechs: string[] } {
  const matchedTopics: string[] = [];
  let topicSum = 0;
  for (const t of candidate.topics) {
    const score = ctx.topicScores.get(t.toLowerCase()) ?? 50;
    if (score >= 65) matchedTopics.push(t);
    topicSum += score;
  }
  const topicAvg =
    candidate.topics.length > 0 ? topicSum / candidate.topics.length : 50;

  const matchedTechs: string[] = [];
  let techSum = 0;
  for (const tech of candidate.technologies) {
    const score = ctx.techScores.get(tech.toLowerCase()) ?? 50;
    if (score >= 65) matchedTechs.push(tech);
    techSum += score;
  }
  const techAvg =
    candidate.technologies.length > 0
      ? techSum / candidate.technologies.length
      : 50;

  // Learning goals keyword match
  const textLower = `${candidate.title} ${candidate.summary} ${candidate.topics.join(" ")}`.toLowerCase();
  let goalHits = 0;
  for (const goal of ctx.learningGoals) {
    const tokens = goal
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length >= 4);
    if (tokens.some((tok) => textLower.includes(tok))) {
      goalHits += 1;
    }
  }
  const goalScore =
    ctx.learningGoals.length > 0
      ? Math.min(100, 40 + (goalHits / ctx.learningGoals.length) * 60)
      : 50;

  // Reading behavior
  let behaviorScore = 50;
  if (candidate.bookmarked) behaviorScore = 75;
  else if (candidate.readingStatus === "reading") behaviorScore = 65;

  // Explicit feedback
  let feedbackScore = 50;
  for (const fb of candidate.feedbackTypes) {
    if (fb === "more_like_this") feedbackScore += 30;
    if (fb === "interesting_later") feedbackScore += 15;
    if (fb === "less_like_this") feedbackScore -= 30;
    if (fb === "not_relevant" || fb === "already_familiar" || fb === "outdated")
      feedbackScore -= 45;
  }
  feedbackScore = clamp100(feedbackScore);

  const relevance =
    topicAvg * 0.35 +
    techAvg * 0.25 +
    goalScore * 0.2 +
    behaviorScore * 0.1 +
    feedbackScore * 0.1;

  return {
    score: clamp100(relevance),
    matchedTopics,
    matchedTechs,
  };
}

export function buildRecommendationReason(
  candidate: CandidateForScoring,
  matchedTopics: string[],
  matchedTechs: string[],
  freshnessScore: number
): string {
  const parts: string[] = [];
  if (matchedTopics.length > 0) {
    parts.push(`matches your interest in ${matchedTopics.slice(0, 2).join(" & ")}`);
  }
  if (matchedTechs.length > 0) {
    parts.push(`uses ${matchedTechs.slice(0, 2).join(", ")}`);
  }
  if (candidate.lifespan === "evergreen" && candidate.publishedAt) {
    const year = new Date(candidate.publishedAt).getUTCFullYear();
    const currentYear = new Date().getUTCFullYear();
    if (year < currentYear) {
      parts.push(`evergreen ${year} deep dive`);
    }
  } else if (freshnessScore >= 90) {
    parts.push("timely recent publication");
  }

  if (parts.length === 0) {
    parts.push(`high technical quality (${Math.round(candidate.qualityScore)}/100) from ${candidate.sourceName}`);
  }

  const joined = parts.join(", ");
  return `Recommended because it ${joined}.`;
}

export function selectDiverseRecommendations(
  candidates: CandidateForScoring[],
  ctx: ScoringContext,
  options: {
    targetCount?: number;
    maxPerSource?: number;
    minQualityScore?: number;
  } = {}
): ScoredCandidate[] {
  const targetCount = options.targetCount ?? 8;
  const maxPerSource = options.maxPerSource ?? 2;
  const minQualityScore = options.minQualityScore ?? 45;

  const eligible = candidates.filter((c) => {
    if (c.qualityScore < minQualityScore) return false;
    if (c.readingStatus === "completed" || c.readingStatus === "archived") {
      return false;
    }
    if (
      c.feedbackTypes.includes("not_relevant") ||
      c.feedbackTypes.includes("already_familiar") ||
      c.feedbackTypes.includes("outdated")
    ) {
      return false;
    }
    return true;
  });

  const preScored = eligible.map((candidate) => {
    const { score: relevanceScore, matchedTopics, matchedTechs } =
      computePersonalRelevance(candidate, ctx);
    const freshnessScore = computeTemporalUsefulness(
      candidate.lifespan,
      candidate.contentType,
      candidate.publishedAt,
      ctx.nowMs
    );

    const baseDiversity = candidate.lifespan === "evergreen" ? 75 : 65;
    const baseFinal =
      0.4 * candidate.qualityScore +
      0.4 * relevanceScore +
      0.15 * freshnessScore +
      0.05 * baseDiversity;

    return {
      candidate,
      qualityScore: clamp100(candidate.qualityScore),
      relevanceScore,
      freshnessScore,
      diversityScore: baseDiversity,
      finalScore: clamp100(baseFinal),
      reason: buildRecommendationReason(
        candidate,
        matchedTopics,
        matchedTechs,
        freshnessScore
      ),
    };
  });

  preScored.sort((a, b) => b.finalScore - a.finalScore);

  const selected: ScoredCandidate[] = [];
  const sourceCounts = new Map<string, number>();
  const topicCounts = new Map<string, number>();

  for (const item of preScored) {
    if (selected.length >= targetCount) break;

    const srcCount = sourceCounts.get(item.candidate.sourceId) ?? 0;
    if (srcCount >= maxPerSource) continue;

    // Penalize over-represented topics slightly for diversity
    const primaryTopic = item.candidate.topics[0]?.toLowerCase() ?? "general";
    const tCount = topicCounts.get(primaryTopic) ?? 0;
    const adjustedDiversity = clamp100(Math.max(20, 90 - tCount * 20));
    const adjustedFinal = clamp100(
      0.4 * item.qualityScore +
        0.4 * item.relevanceScore +
        0.15 * item.freshnessScore +
        0.05 * adjustedDiversity
    );

    selected.push({
      ...item,
      diversityScore: adjustedDiversity,
      finalScore: adjustedFinal,
    });

    sourceCounts.set(item.candidate.sourceId, srcCount + 1);
    topicCounts.set(primaryTopic, tCount + 1);
  }

  return selected;
}
