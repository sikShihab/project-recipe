import { FileState, GoogleGenAI } from "@google/genai";
import { RecipeDraftSchema, type RecipeDraft } from "@/lib/recipes/schema";
import { ImportError } from "@/lib/importing/safe-fetch";
import type { VideoSource } from "@/lib/importing/media/contracts";
import { VideoRecipeCandidateSchema, type VideoEvidence, type VideoRecipeCandidate } from "@/lib/importing/media/video-schema";

export type VideoFieldEvidence = {
  field: string;
  value: string;
  sourceExcerpt: string;
  sourceKind: VideoEvidence["kind"];
  timestampSeconds: number | null;
};

export type VideoRecipeResult = {
  draft: RecipeDraft;
  evidence: { fields: VideoFieldEvidence[] };
  status: "completed" | "partially_completed";
};

function normalized(value: string) {
  return value.toLocaleLowerCase().replace(/\s+/g, " ").trim();
}

function evidenceSupportsText(evidence: VideoEvidence, value: string) {
  const excerpt = normalized(evidence.excerpt);
  const candidate = normalized(value);
  if (excerpt.includes(candidate)) return true;
  if (evidence.kind !== "visual") return false;

  // Visual observations are descriptive; require at least one meaningful
  // content word to overlap instead of trusting every model-provided claim.
  const ignored = new Set(["a", "an", "the", "and", "or", "of", "to", "with", "in", "on", "for"]);
  const candidateWords = candidate.split(/[^\\p{L}\\p{N}]+/u).filter((word) => word.length > 2 && !ignored.has(word));
  const excerptWords = new Set(excerpt.split(/[^\\p{L}\\p{N}]+/u).filter(Boolean));
  return candidateWords.some((word) => excerptWords.has(word));
}

const NUMBER_WORDS: Record<string, number> = {
  zero: 0, one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  half: 0.5, quarter: 0.25,
};

function evidenceSupportsNumber(evidence: VideoEvidence, value: number) {
  const excerpt = normalized(evidence.excerpt);
  const numeric = new RegExp(`(^|\\\\D)${String(value).replace(".", "\\\\.")}(?=\\\\D|$)`);
  if (numeric.test(excerpt)) return true;
  const word = Object.entries(NUMBER_WORDS).find(([, number]) => number === value)?.[0];
  return word ? new RegExp(`\\\\b${word}\\\\b`, "i").test(excerpt) : false;
}

function fieldEvidence(field: string, value: string | number | null, evidence: VideoEvidence | null): VideoFieldEvidence[] {
  if (value === null || !evidence) return [];
  return [{
    field,
    value: String(value),
    sourceExcerpt: evidence.excerpt,
    sourceKind: evidence.kind,
    timestampSeconds: evidence.timestampSeconds,
  }];
}

export function normalizeVideoRecipeCandidate(candidate: VideoRecipeCandidate): VideoRecipeResult {
  const fields: VideoFieldEvidence[] = [];
  const textValue = (field: string, item: VideoRecipeCandidate["title"], maxLength: number) => {
    if (!item.value || !item.evidence || !evidenceSupportsText(item.evidence, item.value)) return null;
    fields.push(...fieldEvidence(field, item.value, item.evidence));
    return item.value.slice(0, maxLength);
  };
  const numberValue = (field: string, item: VideoRecipeCandidate["prepTimeMinutes"]) => {
    if (item.value === null || !item.evidence || !evidenceSupportsNumber(item.evidence, item.value)) return null;
    fields.push(...fieldEvidence(field, item.value, item.evidence));
    return item.value;
  };

  const ingredients = candidate.ingredients.flatMap((item, index) => {
    if (!evidenceSupportsText(item.evidence, item.name)) return [];
    const quantity = item.quantity !== null && evidenceSupportsNumber(item.evidence, item.quantity)
      ? item.quantity
      : null;
    const unit = item.unit && evidenceSupportsText(item.evidence, item.unit) ? item.unit : null;
    const preparation = item.preparation && evidenceSupportsText(item.evidence, item.preparation)
      ? item.preparation
      : null;
    fields.push(...fieldEvidence(`ingredients.${index}`, item.name, item.evidence));
    if (quantity !== null) fields.push(...fieldEvidence(`ingredients.${index}.quantity`, quantity, item.evidence));
    return [{
      name: item.name.slice(0, 300),
      quantity,
      unit: unit?.slice(0, 80) ?? null,
      preparation: preparation?.slice(0, 300) ?? null,
      originalText: item.evidence.excerpt.slice(0, 500),
      ambiguous: quantity === null,
    }];
  });

  const instructions = candidate.instructions.flatMap((item, index) => {
    if (!evidenceSupportsText(item.evidence, item.text)) return [];
    const durationMinutes = item.durationMinutes !== null && evidenceSupportsNumber(item.evidence, item.durationMinutes)
      ? item.durationMinutes
      : null;
    fields.push(...fieldEvidence(`instructions.${index}`, item.text, item.evidence));
    return [{
      text: item.text.slice(0, 4000),
      durationMinutes,
      originalText: item.evidence.excerpt.slice(0, 4000),
    }];
  });

  const dietaryLabels = candidate.dietaryLabels.flatMap((item, index) => {
    if (!evidenceSupportsText(item.evidence, item.value)) return [];
    fields.push(...fieldEvidence(`dietaryLabels.${index}`, item.value, item.evidence));
    return [item.value.slice(0, 60)];
  });
  const tags = candidate.tags.flatMap((item, index) => {
    if (!evidenceSupportsText(item.evidence, item.value)) return [];
    fields.push(...fieldEvidence(`tags.${index}`, item.value, item.evidence));
    return [item.value.slice(0, 60)];
  });

  const draft = RecipeDraftSchema.parse({
    title: textValue("title", candidate.title, 200),
    description: textValue("description", candidate.description, 4000),
    ingredients,
    instructions,
    prepTimeMinutes: numberValue("prepTimeMinutes", candidate.prepTimeMinutes),
    cookTimeMinutes: numberValue("cookTimeMinutes", candidate.cookTimeMinutes),
    totalTimeMinutes: numberValue("totalTimeMinutes", candidate.totalTimeMinutes),
    servings: numberValue("servings", candidate.servings),
    cuisine: textValue("cuisine", candidate.cuisine, 100),
    category: textValue("category", candidate.category, 100),
    dietaryLabels,
    tags,
  });
  if (!draft.title && !draft.ingredients.length && !draft.instructions.length) {
    throw new ImportError("We couldn't identify recipe details in this video. You can still add the recipe manually.", "no_recipe_found");
  }
  return {
    draft,
    evidence: { fields: fields.slice(0, 500) },
    status: draft.ingredients.length > 0 && draft.instructions.length > 0 ? "completed" : "partially_completed",
  };
}

const videoPrompt = [
  "Extract a recipe from this video only. Use both its spoken audio and visual frames, including legible on-screen text and visible cooking actions.",
  "Never infer or invent an ingredient, amount, unit, cooking time, temperature, or instruction. Leave unsupported values null or omit the list item.",
  "Return one JSON object with title, description, ingredients, instructions, prepTimeMinutes, cookTimeMinutes, totalTimeMinutes, servings, cuisine, category, dietaryLabels, and tags.",
  "Every non-null field must include evidence with kind (spoken, on_screen, or visual), a short exact quote or concise visual observation, and timestampSeconds when you can identify the moment; use null timestamp otherwise.",
  "Ingredient quantity and unit must be null unless clearly spoken or legible on screen. Keep preparation order and preserve cooking temperatures in instruction text when explicitly stated.",
  "For each ingredient return name, quantity, unit, preparation, and evidence. For each instruction return text, durationMinutes, and evidence. Return evidence as null for missing scalar values and empty arrays for unsupported lists.",
].join(" ");

async function waitForFile(ai: GoogleGenAI, name: string) {
  let file = await ai.files.get({ name });
  for (let attempt = 0; file.state === FileState.PROCESSING && attempt < 30; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    file = await ai.files.get({ name });
  }
  if (file.state !== FileState.ACTIVE || !file.uri) {
    throw new ImportError("The uploaded video could not be prepared for analysis. Try another video or add the recipe manually.", "video_processing_failed");
  }
  return file;
}

export async function extractRecipeFromVideo(source: VideoSource): Promise<VideoRecipeResult> {
  const apiKey = process.env.AI_API_KEY;
  const model = process.env.AI_MODEL;
  if (!apiKey || !model) {
    throw new ImportError("Video analysis is not configured. You can still add the recipe manually.", "provider_unavailable");
  }

  const ai = new GoogleGenAI({ apiKey });
  let uploadedFileName: string | null = null;
  try {
    let videoInput: { type: "video"; uri: string; mime_type?: string; processing?: "auto" };
    if (source.kind === "youtube_url") {
      videoInput = { type: "video", uri: source.url, processing: "auto" };
    } else {
      const copy = new ArrayBuffer(source.bytes.byteLength);
      new Uint8Array(copy).set(source.bytes);
      const uploaded = await ai.files.upload({
        file: new Blob([copy], { type: source.mimeType }),
        config: { mimeType: source.mimeType, displayName: "Project Recipe video" },
      });
      if (!uploaded.name) throw new ImportError("The video upload did not complete.", "video_processing_failed");
      uploadedFileName = uploaded.name;
      const readyFile = await waitForFile(ai, uploaded.name);
      const fileUri = readyFile.uri;
      if (!fileUri) throw new ImportError("The uploaded video URI is unavailable.", "video_processing_failed");
      videoInput = {
        type: "video",
        uri: fileUri,
        mime_type: readyFile.mimeType ?? source.mimeType,
        processing: "auto",
      };
    }

    const interaction = await ai.interactions.create({
      model,
      store: false,
      input: [videoInput, { type: "text", text: videoPrompt }],
      response_format: { type: "text", mime_type: "application/json" },
    });
    if (!interaction.output_text) {
      throw new ImportError("Gemini did not return recipe details from this video. Add the recipe manually instead.", "invalid_extraction");
    }
    let rawCandidate: unknown;
    try {
      rawCandidate = JSON.parse(interaction.output_text);
    } catch {
      throw new ImportError("Gemini returned recipe details in an unsupported format. Add the recipe manually instead.", "invalid_extraction");
    }
    const parsed = VideoRecipeCandidateSchema.safeParse(rawCandidate);
    if (!parsed.success) {
      throw new ImportError("Gemini could not prepare a reliable recipe draft from this video. Add it manually instead.", "invalid_extraction");
    }
    return normalizeVideoRecipeCandidate(parsed.data);
  } catch (error) {
    if (error instanceof ImportError) throw error;
    throw new ImportError("We couldn't analyze this video. Try again or add the recipe manually.", "video_analysis_failed");
  } finally {
    if (uploadedFileName) {
      try {
        await ai.files.delete({ name: uploadedFileName });
      } catch {
        // Gemini also expires uploaded files automatically; cleanup must not mask extraction results.
      }
    }
  }
}