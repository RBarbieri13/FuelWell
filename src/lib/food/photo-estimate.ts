import { searchFoods } from "@/lib/food-database";
import { isConfidentMatch } from "@/lib/search-utils";
import type { MacroTotals } from "@/lib/fuelwell-data";
import {
  createCoachProviderClient,
  providerModelCandidates,
  resolveCoachProviderConfig,
} from "@/lib/coach/provider-client";
import { MeteringError, meteredProviderCall, providerAttemptIds } from "@/lib/coach/paid-usage";

export type PhotoEstimateCandidate = {
  name: string;
  portionLabel: string;
  totals: MacroTotals;
  source: "vision_model" | "description_search";
  sourceNote: string;
};

export type PhotoEstimateResult = {
  enabled: boolean;
  candidates: PhotoEstimateCandidate[];
  reviewRequired: true;
  sourceNote: string;
};

function candidateFromName(name: string, source: PhotoEstimateCandidate["source"]): PhotoEstimateCandidate | null {
  const food = searchFoods(name, 1)[0];
  // Name only: category and tags would let "dragon fruit" settle on any fruit.
  if (!food || !isConfidentMatch(name, [food.name])) return null;
  const serving = food.commonServings[1] ?? food.commonServings[0] ?? { label: "100 g", amount: 100 };
  const f = serving.amount / 100;
  return {
    name: food.name,
    portionLabel: serving.label,
    totals: {
      calories: Math.round(food.per100.kcal * f),
      protein: Math.round(food.per100.protein * f),
      carbs: Math.round(food.per100.carbs * f),
      fat: Math.round(food.per100.fat * f),
    },
    source,
    sourceNote:
      source === "vision_model"
        ? "The photo suggests this food. Nutrition uses a FuelWell database serving. Check the assumed portion."
        : "Your description suggests this food. Nutrition uses a FuelWell database serving. Check the assumed portion.",
  };
}

export function estimateFromDescription(description: string): PhotoEstimateCandidate[] {
  const words = description
    .split(/[,;\n]+|\band\b/i)
    .map((part) => part.trim())
    .filter((part) => part.length >= 2);
  const candidates: PhotoEstimateCandidate[] = [];
  for (const part of words) {
    const candidate = candidateFromName(part, "description_search");
    if (candidate && !candidates.some((c) => c.name === candidate.name)) {
      candidates.push(candidate);
    }
    if (candidates.length === 4) break;
  }
  return candidates;
}

export async function estimateFromImage(input: {
  dataUrl: string;
  description?: string;
}, userId: string, requestKey: string | null = null): Promise<PhotoEstimateResult> {
  const enabled = process.env.PHOTO_LOGGING_ENABLED === "true";
  if (!enabled) {
    return {
      enabled: false,
      candidates: input.description ? estimateFromDescription(input.description) : [],
      reviewRequired: true,
      sourceNote:
        "Photo AI is behind a kill switch. Draft candidates can come from your description, but the photo itself was not analyzed.",
    };
  }

  const providerConfig = resolveCoachProviderConfig();
  if (!providerConfig) {
    return {
      enabled: false,
      candidates: input.description ? estimateFromDescription(input.description) : [],
      reviewRequired: true,
      sourceNote:
        "Photo AI is enabled but no approved server provider is configured. No image analysis ran.",
    };
  }

  const match = input.dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!match) {
    return {
      enabled: false,
      candidates: input.description ? estimateFromDescription(input.description) : [],
      reviewRequired: true,
      sourceNote: "Unsupported image format. Use JPG, PNG, or WebP.",
    };
  }

  const anthropic = createCoachProviderClient(providerConfig);
  const models = providerModelCandidates(
    providerConfig,
    process.env.PHOTO_LOGGING_MODEL ?? "claude-haiku-4-5",
  );
  let message: Awaited<ReturnType<typeof anthropic.messages.create>> | null = null;
  const nextAttemptId = providerAttemptIds(userId, "photo", requestKey);
  for (const model of models) {
    try {
      const result = await meteredProviderCall(userId, "photo", model, 500, 0, (requestOptions) => anthropic.messages.create({
        model,
        max_tokens: 500,
        system:
          "Identify likely foods in the meal photo. Return only JSON: {\"foods\":[\"short food name\"]}. Do not estimate calories.",
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                source: { type: "base64", media_type: match[1] as "image/jpeg" | "image/png" | "image/webp", data: match[2] },
              },
              {
                type: "text",
                text: input.description
                  ? `User note: ${input.description}`
                  : "List the likely foods in this meal photo.",
              },
            ],
          },
        ],
      }, requestOptions), nextAttemptId());
      message = result.message;
      break;
    } catch (error) {
      if (error instanceof MeteringError) throw error;
      // Try the next approved vision-capable Gateway model.
    }
  }
  if (!message) {
    return {
      enabled: false,
      candidates: input.description ? estimateFromDescription(input.description) : [],
      reviewRequired: true,
      sourceNote:
        "Photo analysis is temporarily unavailable. Any draft comes from your description and must be reviewed before saving.",
    };
  }
  const text = message.content.find((block) => block.type === "text")?.text ?? "{}";
  let names: string[] = [];
  try {
    const parsed = JSON.parse(text) as { foods?: string[] };
    names = Array.isArray(parsed.foods) ? parsed.foods.filter((food): food is string => typeof food === "string" && food.length <= 200).slice(0, 4) : [];
  } catch {
    names = [];
  }
  const candidates = names
    .map((name) => candidateFromName(name, "vision_model"))
    .filter((candidate): candidate is PhotoEstimateCandidate => candidate !== null);
  return {
    enabled: true,
    candidates,
    reviewRequired: true,
    sourceNote: "AI photo estimate. Review every item before saving; no meal is auto-logged.",
  };
}
