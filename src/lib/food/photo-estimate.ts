import { candidateFromName, readDescription, type PhotoEstimateCandidate, type PhotoEstimateResult } from "@/lib/food/describe-meal";
import {
  createCoachProviderClient,
  providerModelCandidates,
  resolveCoachProviderConfig,
} from "@/lib/coach/provider-client";
import { MeteringError, meteredProviderCall, providerAttemptIds } from "@/lib/coach/paid-usage";

// Pure parsing lives in describe-meal so the client can read a description without server imports.
export { estimateFromDescription, readDescription } from "@/lib/food/describe-meal";
export type { PhotoEstimateCandidate, PhotoEstimateResult } from "@/lib/food/describe-meal";

function describe(description: string | undefined) {
  return description ? readDescription(description) : { candidates: [], unmatched: [] };
}

export async function estimateFromImage(input: {
  dataUrl: string;
  description?: string;
}, userId: string, requestKey: string | null = null): Promise<PhotoEstimateResult> {
  const enabled = process.env.PHOTO_LOGGING_ENABLED === "true";
  if (!enabled) {
    return {
      enabled: false,
      ...describe(input.description),
      reviewRequired: true,
      sourceNote:
        "Photo AI is behind a kill switch. Draft candidates can come from your description, but the photo itself was not analyzed.",
    };
  }

  const providerConfig = resolveCoachProviderConfig();
  if (!providerConfig) {
    return {
      enabled: false,
      ...describe(input.description),
      reviewRequired: true,
      sourceNote:
        "Photo AI is enabled but no approved server provider is configured. No image analysis ran.",
    };
  }

  const match = input.dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!match) {
    return {
      enabled: false,
      ...describe(input.description),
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
      ...describe(input.description),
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
  const matched = names.map((name) => ({ name, candidate: candidateFromName(name, "vision_model") }));
  const candidates = matched
    .map((entry) => entry.candidate)
    .filter((candidate): candidate is PhotoEstimateCandidate => candidate !== null);
  return {
    enabled: true,
    candidates,
    unmatched: matched.filter((entry) => entry.candidate === null).map((entry) => entry.name),
    reviewRequired: true,
    sourceNote: "AI photo estimate. Review every item before saving; no meal is auto-logged.",
  };
}
