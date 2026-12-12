import { eq, sql } from "drizzle-orm";
import { aiUsageDaily } from "@/src/db/schema";
import type { AppDatabase } from "@/src/db/client";
import {
  computeQualityScore,
  evaluationOutputSchema,
  type EvaluationOutput,
} from "./schema";

export const WORKERS_AI_MODEL = "@cf/meta/llama-3.1-8b-instruct-fast";
export const EVALUATION_PROMPT_VERSION = "v1.0.0";
// Free tier allows 10,000 neurons/day; cap at 9,000 for safety margin.
export const DAILY_NEURON_BUDGET = 9_000;
const ESTIMATED_NEURONS_PER_CALL = 180;

export async function getTodayAiUsage(
  db: AppDatabase,
  dateStr: string = new Date().toISOString().slice(0, 10)
) {
  const rows = await db
    .select()
    .from(aiUsageDaily)
    .where(eq(aiUsageDaily.usageDate, dateStr))
    .limit(1);

  return (
    rows[0] ?? {
      usageDate: dateStr,
      neuronsUsed: 0,
      requestsCount: 0,
      fallbackCount: 0,
      updatedAt: new Date().toISOString(),
    }
  );
}

export async function recordAiUsage(
  db: AppDatabase,
  options: { neurons?: number; isFallback?: boolean; dateStr?: string }
) {
  const dateStr = options.dateStr ?? new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();
  const neurons = options.neurons ?? 0;
  const reqInc = options.isFallback ? 0 : 1;
  const fbInc = options.isFallback ? 1 : 0;

  await db
    .insert(aiUsageDaily)
    .values({
      usageDate: dateStr,
      neuronsUsed: neurons,
      requestsCount: reqInc,
      fallbackCount: fbInc,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: aiUsageDaily.usageDate,
      set: {
        neuronsUsed: sql`${aiUsageDaily.neuronsUsed} + ${neurons}`,
        requestsCount: sql`${aiUsageDaily.requestsCount} + ${reqInc}`,
        fallbackCount: sql`${aiUsageDaily.fallbackCount} + ${fbInc}`,
        updatedAt: now,
      },
    });
}

function buildEvaluationPrompt(input: {
  title: string;
  publisher: string | null;
  publishedAt: string | null;
  content: string;
}): string {
  const excerpt = input.content.slice(0, 4500);
  return [
    "Evaluate this technical article and respond ONLY with valid JSON matching the schema.",
    `Title: ${input.title}`,
    `Publisher: ${input.publisher ?? "Unknown"}`,
    `Published: ${input.publishedAt ?? "Unknown"}`,
    `Excerpt:\n${excerpt}`,
    "",
    "JSON keys required:",
    "technicalDepth (1-5), educationalValue (1-5), practicalApplicability (1-5), originality (1-5), sourceCredibility (1-5),",
    "contentType (engineering_case_study|technical_tutorial|research_paper|architecture_deep_dive|product_announcement|engineering_opinion|documentation|benchmark_experiment|industry_analysis),",
    "difficulty (beginner|intermediate|advanced|research_level),",
    "lifespan (evergreen|time_sensitive|version_dependent),",
    "topics (1-5 short strings), technologies (0-8 short strings),",
    "problemStatement, technicalApproach, architectureOverview, tradeOffs,",
    "keyConcepts (1-6 strings), learningOutcomes (1-4 strings), summary, whyItMatters, potentialOutdatedness, evaluationExplanation.",
  ].join("\n");
}

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error("No JSON object found in AI response");
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
}

export async function evaluateWithWorkersAi(
  ai: Ai,
  input: {
    title: string;
    publisher: string | null;
    publishedAt: string | null;
    content: string;
  }
): Promise<{
  output: EvaluationOutput;
  qualityScore: number;
  neuronsEstimated: number;
}> {
  const prompt = buildEvaluationPrompt(input);
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = (await ai.run(
      WORKERS_AI_MODEL as keyof AiModels,
      {
        messages: [
          {
            role: "system",
            content:
              "You are a senior software engineer evaluating technical articles. Output strict JSON only.",
          },
          { role: "user", content: prompt },
        ],
        max_tokens: 700,
        temperature: 0.2,
      } as BaseAiTextGeneration["inputs"]
    )) as { response?: string };

    try {
      const rawText = response?.response ?? "";
      const parsedJson = extractJsonObject(rawText);
      const output = evaluationOutputSchema.parse(parsedJson);
      const qualityScore = computeQualityScore(output);
      return {
        output,
        qualityScore,
        neuronsEstimated: ESTIMATED_NEURONS_PER_CALL * (attempt + 1),
      };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }

  throw lastError ?? new Error("Workers AI evaluation failed");
}
