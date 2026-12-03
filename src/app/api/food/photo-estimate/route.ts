import { z } from "zod";
import { checkPhotoNetworkLimit } from "@/lib/coach/photo-network-limit";
import { readBoundedJson } from "@/lib/bounded-json";
import { MeteringError } from "@/lib/coach/paid-usage";
import {
  estimateFromDescription,
  estimateFromImage,
  type PhotoEstimateResult,
} from "@/lib/food/photo-estimate";
import { identityUnavailable, readApiIdentity } from "@/lib/api-identity";
import { hasSupabaseConfig } from "@/lib/preview-session";

const MAX_IMAGE_DATA_URL_LENGTH = 7_000_000;
const MAX_REQUEST_BYTES = MAX_IMAGE_DATA_URL_LENGTH + 10_000;
const SUPPORTED_IMAGE_DATA_URL = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

const requestSchema = z.object({
  imageDataUrl: z.preprocess(
    (value) => (value === null ? undefined : value),
    z
      .string()
      .max(MAX_IMAGE_DATA_URL_LENGTH)
      .regex(SUPPORTED_IMAGE_DATA_URL)
      .optional()
      .describe("JPG, PNG, or WebP data URL.")
  ),
  description: z.string().trim().min(1).max(500).optional(),
});

function descriptionFallback(description: string | undefined, sourceNote: string): PhotoEstimateResult {
  return {
    enabled: false,
    candidates: description ? estimateFromDescription(description) : [],
    reviewRequired: true,
    sourceNote,
  };
}

function resultResponse(result: PhotoEstimateResult) {
  return Response.json(result, {
    status: result.enabled || result.candidates.length > 0 ? 200 : 202,
  });
}

export async function POST(request: Request) {
  let raw: unknown;
  try { raw = await readBoundedJson(request, MAX_REQUEST_BYTES); }
  catch { return Response.json({ error: "That photo is too large. Choose a smaller image and try again." }, { status: 413 }); }
  const parsed = requestSchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ error: "Upload a meal photo or add a short description." }, { status: 400 });
  }
  const { imageDataUrl, description } = parsed.data;
  if (!imageDataUrl && !description) {
    return Response.json({ error: "Upload a meal photo or add a short description." }, { status: 400 });
  }

  // Description search is deterministic and local. It never needs auth and
  // must never initialize a paid provider, even when photo logging is enabled.
  if (!imageDataUrl) {
    return resultResponse(
      descriptionFallback(
        description,
        "Draft candidates came from your description. Review every item before saving.",
      ),
    );
  }

  // The kill switch is also a zero-provider path. Keep preview and local
  // development useful without creating paid inference traffic.
  if (process.env.PHOTO_LOGGING_ENABLED !== "true") {
    return resultResponse(
      descriptionFallback(
        description,
        "Photo AI is currently unavailable. Any draft comes from your description and must be reviewed before saving.",
      ),
    );
  }

  if (!hasSupabaseConfig()) {
    return Response.json({ error: "Photo analysis is temporarily unavailable. Try again later." }, { status: 503 });
  }

  // Identity is settled before the network limit, the usage reservation and the provider.
  const identity = await readApiIdentity();
  if (identity.status === "unavailable") return identityUnavailable();
  if (identity.status === "signed-out") {
    return Response.json({ error: "Sign in to analyze a meal photo." }, { status: 401 });
  }
  const { user } = identity;

  try {
    await checkPhotoNetworkLimit(request.headers, user.id);
    const result = await estimateFromImage({ dataUrl: imageDataUrl, description }, user.id, request.headers.get("idempotency-key"));
    return resultResponse(result);
  } catch (error) {
    if (error instanceof MeteringError) {
      // The shared text points at saved history, which a photo estimate does not have.
      const message = error.reason === "duplicate" ? "This photo was already sent. Choose it again to retry." : error.message;
      return Response.json({ error: message, budgetExceeded: error.reason === "budget" }, { status: error.status });
    }
    return Response.json({ error: "Photo analysis is temporarily unavailable. Try again later." }, { status: 503 });
  }
}
