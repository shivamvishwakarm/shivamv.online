import { z } from "zod";

export const CONTENT_TYPES = [
  "engineering_case_study",
  "technical_tutorial",
  "research_paper",
  "architecture_deep_dive",
  "product_announcement",
  "engineering_opinion",
  "documentation",
  "benchmark_experiment",
  "industry_analysis",
] as const;

export const DIFFICULTIES = [
  "beginner",
  "intermediate",
  "advanced",
  "research_level",
] as const;

export const LIFESPANS = [
  "evergreen",
  "time_sensitive",
  "version_dependent",
] as const;

export const evaluationOutputSchema = z.object({
  technicalDepth: z.number().int().min(1).max(5),
  educationalValue: z.number().int().min(1).max(5),
  practicalApplicability: z.number().int().min(1).max(5),
  originality: z.number().int().min(1).max(5),
  sourceCredibility: z.number().int().min(1).max(5),
  contentType: z.enum(CONTENT_TYPES),
  difficulty: z.enum(DIFFICULTIES),
  lifespan: z.enum(LIFESPANS),
  topics: z.array(z.string().min(1).max(60)).min(1).max(6),
  technologies: z.array(z.string().min(1).max(40)).max(10),
  problemStatement: z.string().min(5).max(500),
  technicalApproach: z.string().min(5).max(600),
  architectureOverview: z.string().max(600).optional().default(""),
  tradeOffs: z.string().max(500).optional().default(""),
  keyConcepts: z.array(z.string().min(1).max(80)).min(1).max(8),
  learningOutcomes: z.array(z.string().min(1).max(160)).min(1).max(5),
  summary: z.string().min(10).max(600),
  whyItMatters: z.string().max(400).optional().default(""),
  potentialOutdatedness: z.string().max(300).optional().default(""),
  evaluationExplanation: z.string().min(5).max(500),
});

export type EvaluationOutput = z.infer<typeof evaluationOutputSchema>;

export function computeQualityScore(scores: {
  technicalDepth: number;
  educationalValue: number;
  practicalApplicability: number;
  originality: number;
  sourceCredibility: number;
}): number {
  const weighted =
    scores.technicalDepth * 0.3 +
    scores.educationalValue * 0.25 +
    scores.practicalApplicability * 0.2 +
    scores.originality * 0.15 +
    scores.sourceCredibility * 0.1;
  return Math.round(weighted * 20 * 100) / 100;
}

export function slugifyTag(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
