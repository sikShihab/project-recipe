import { parse } from "parse5";
import { RecipeDraftSchema, type RecipeDraft, type AiCandidate } from "@/lib/recipes/schema";
import { parseIngredientLine } from "@/lib/recipes/quantity";
import { fetchPublicPage, ImportError, validateImportUrl } from "@/lib/importing/safe-fetch";
import { getSourceAdapter } from "@/lib/importing/platforms";
import { extractWithAi } from "@/lib/importing/provider";
import { acquireVideoFromUrl } from "@/lib/importing/media/adapters";
import { getVideoMaxBytes } from "@/lib/importing/media/config";
import { extractRecipeFromVideo } from "@/lib/importing/media/gemini-video";

export type ImportEvidence = {
  title?: string;
  description?: string;
  ingredients?: string[];
  instructions?: string[];
  fields?: Array<{
    field: string;
    value: string;
    sourceExcerpt: string;
    sourceKind?: "spoken" | "on_screen" | "visual";
    timestampSeconds?: number | null;
  }>;
  structuredDataFound: boolean;
};

export type ImportResult = {
  draft: RecipeDraft;
  finalUrl: string;
  sourcePlatform: string;
  sourceTitle: string | null;
  creatorName: string | null;
  attribution: string | null;
  evidence: ImportEvidence;
  status: "completed" | "partially_completed";
};

export type StructuredExtraction = {
  draft: RecipeDraft | null;
  fields: Array<{ field: string; value: string; sourceExcerpt: string }>;
};

function recipeNodes(value: unknown): Record<string, unknown>[] {
  const pending: unknown[] = [value];
  const nodes: Record<string, unknown>[] = [];
  let visited = 0;
  while (pending.length && visited < 20_000) {
    const current = pending.pop();
    visited += 1;
    if (Array.isArray(current)) {
      for (let index = current.length - 1; index >= 0; index -= 1) pending.push(current[index]);
      continue;
    }
    if (!current || typeof current !== "object") continue;
    const node = current as Record<string, unknown>;
    const type = node["@type"];
    if ((typeof type === "string" && type.toLowerCase() === "recipe") ||
        (Array.isArray(type) && type.some((entry) => String(entry).toLowerCase() === "recipe"))) {
      nodes.push(node);
    }
    if (Array.isArray(node["@graph"])) pending.push(...node["@graph"]);
  }
  return nodes;
}

function parseDuration(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = value.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i);
  if (!match) return null;
  const minutes = Number(match[1] ?? 0) * 1440 + Number(match[2] ?? 0) * 60 +
    Number(match[3] ?? 0) + Number(match[4] ?? 0) / 60;
  return minutes > 0 ? Math.round(minutes) : null;
}

function text(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (Array.isArray(value)) {
    const joined = value.map(text).filter(Boolean).join(", ");
    return joined || null;
  }
  if (value && typeof value === "object" && "name" in value) {
    return text((value as { name?: unknown }).name);
  }
  return null;
}

function textList(value: unknown): string[] {
  if (typeof value === "string") return value.split(",").map((item) => item.trim().slice(0, 60)).filter(Boolean).slice(0, 30);
  if (Array.isArray(value)) return value.map(text).filter((item): item is string => Boolean(item)).map((item) => item.slice(0, 60)).slice(0, 30);
  const single = text(value);
  return single ? [single.slice(0, 60)] : [];
}

function recipeInstructionTexts(value: unknown): string[] {
  const pending: unknown[] = Array.isArray(value) ? [...value].reverse() : [value];
  const result: string[] = [];
  let visited = 0;
  while (pending.length && visited < 2_000 && result.length < 100) {
    const step = pending.pop();
    visited += 1;
    if (typeof step === "string") {
      if (step.trim()) result.push(step.trim());
    } else if (step && typeof step === "object") {
      const item = step as { text?: unknown; itemListElement?: unknown };
      if (Array.isArray(item.itemListElement)) pending.push(...[...item.itemListElement].reverse());
      else if (typeof item.text === "string" && item.text.trim()) result.push(item.text.trim());
    }
  }
  return result;
}

function draftFromSchema(node: Record<string, unknown>): RecipeDraft {
  const ingredients = Array.isArray(node.recipeIngredient)
    ? node.recipeIngredient.slice(0, 120).flatMap((item) => {
      if (typeof item !== "string" || !item.trim()) return [];
      const parsed = parseIngredientLine(item);
      return [{ ...parsed, name: parsed.name.slice(0, 300), originalText: parsed.originalText.slice(0, 500), preparation: null }];
    })
    : [];
  const instructions = recipeInstructionTexts(node.recipeInstructions).map((instruction) => ({
    text: instruction.slice(0, 4000),
    durationMinutes: null,
    originalText: instruction.slice(0, 4000),
  }));
  const rawServings = text(node.recipeYield);
  const servingsMatch = rawServings?.match(/^\s*(\d+(?:\.\d+)?)\s*(?:servings?|portions?)?\s*$/i);
  return RecipeDraftSchema.parse({
    title: text(node.name)?.slice(0, 200) ?? null,
    description: text(node.description)?.slice(0, 4000) ?? null,
    ingredients,
    instructions,
    prepTimeMinutes: parseDuration(node.prepTime),
    cookTimeMinutes: parseDuration(node.cookTime),
    totalTimeMinutes: parseDuration(node.totalTime),
    servings: servingsMatch ? Number(servingsMatch[1]) : null,
    cuisine: text(node.recipeCuisine)?.slice(0, 100) ?? null,
    category: text(node.recipeCategory)?.slice(0, 100) ?? null,
    dietaryLabels: textList(node.suitableForDiet),
    tags: textList(node.keywords),
  });
}

function hasUsefulData(draft: RecipeDraft) {
  return Boolean(draft.title || draft.ingredients.length || draft.instructions.length);
}

type HtmlNode = {
  nodeName: string;
  tagName?: string;
  value?: string;
  attrs?: Array<{ name: string; value: string }>;
  childNodes?: HtmlNode[];
};

function visit(node: HtmlNode, callback: (node: HtmlNode) => void) {
  const pending = [node];
  let visited = 0;
  while (pending.length) {
    if (visited++ >= 50_000) throw new ImportError("The source page is too complex to import.", "content_too_large");
    const current = pending.pop()!;
    callback(current);
    for (let index = (current.childNodes?.length ?? 0) - 1; index >= 0; index -= 1) {
      pending.push(current.childNodes![index]);
    }
  }
}

function attribute(node: HtmlNode, name: string) {
  return node.attrs?.find((item) => item.name === name)?.value;
}

function textContent(node: HtmlNode, omitUnsafeNodes = false): string {
  const pending = [node];
  const result: string[] = [];
  let visited = 0;
  while (pending.length) {
    if (visited++ >= 50_000) throw new ImportError("The source page is too complex to import.", "content_too_large");
    const current = pending.pop()!;
    if (current.nodeName === "#text") {
      result.push(current.value ?? "");
      continue;
    }
    if (omitUnsafeNodes && ["script", "style", "noscript", "iframe", "svg"].includes(current.tagName ?? "")) continue;
    for (let index = (current.childNodes?.length ?? 0) - 1; index >= 0; index -= 1) {
      pending.push(current.childNodes![index]);
    }
  }
  return result.join(" ");
}

export function robotsDisallows(robotsText: string, url: URL, userAgent = "ProjectRecipeBot"): boolean {
  const groups: Array<{ agents: string[]; rules: Array<{ allow: boolean; path: string }> }> = [];
  let current: { agents: string[]; rules: Array<{ allow: boolean; path: string }> } | null = null;
  for (const rawLine of robotsText.split(/\r?\n/)) {
    const line = rawLine.split("#", 1)[0].trim();
    const separator = line.indexOf(":");
    if (!line || separator < 0) continue;
    const key = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();
    if (key === "user-agent") {
      if (!current || current.rules.length > 0) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
    } else if ((key === "allow" || key === "disallow") && value && current) {
      current.rules.push({ allow: key === "allow", path: value });
    }
  }
  const agent = userAgent.toLowerCase();
  const matchingGroups = groups.filter((group) => group.agents.some((item) => item === "*" || agent.includes(item)));
  const specific = matchingGroups.filter((group) => group.agents.some((item) => item !== "*"));
  const selectedGroups = specific.length ? specific : matchingGroups;
  const target = `${url.pathname}${url.search}`;
  const matchingRules = selectedGroups.flatMap((group) => group.rules).filter((rule) => {
    const pattern = rule.path.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$");
    return new RegExp(`^${pattern}`).test(target);
  }).sort((a, b) => b.path.length - a.path.length);
  return matchingRules[0]?.allow === false;
}

export function createRobotsPolicyChecker(
  fetcher: typeof fetchPublicPage = fetchPublicPage,
) {
  const policies = new Map<string, ReturnType<typeof fetchPublicPage>>();
  return async (url: URL) => {
    let policy = policies.get(url.origin);
    if (!policy) {
      policy = fetcher(new URL("/robots.txt", url.origin).toString(), { allowErrorStatus: true });
      policies.set(url.origin, policy);
    }
    const robots = await policy;
    if (robots.statusCode === 401 || robots.statusCode === 403 || robots.statusCode >= 500) {
      throw new ImportError("This website does not allow automated recipe imports right now.", "source_restricted");
    }
    if (robots.statusCode >= 200 && robots.statusCode < 300 && robotsDisallows(robots.html, url)) {
      throw new ImportError("This website does not allow automated access to that page.", "source_restricted");
    }
  };
}

function firstMeta(document: HtmlNode, key: string, value: string): string | null {
  let result: string | null = null;
  visit(document, (node) => {
    if (result || node.tagName !== "meta") return;
    if (attribute(node, key)?.toLowerCase() === value.toLowerCase()) {
      result = attribute(node, "content")?.trim() || null;
    }
  });
  return result;
}

function verifyQuote(source: string, quote: string | null) {
  if (!quote) return false;
  const normalize = (value: string) => value.toLocaleLowerCase().replace(/\s+/g, " ").trim();
  return normalize(source).includes(normalize(quote));
}

function verifiedCandidateValue(source: string, value: string | number | null, quote: string | null) {
  if (value === null || !quote || !verifyQuote(source, quote)) return false;
  if (typeof value === "number") {
    const matches = quote.match(/\d+(?:\.\d+)?/g) ?? [];
    return matches.length === 1 && Number(matches[0]) === value;
  }
  return verifyQuote(quote, value);
}

function applyAiCandidate(candidate: AiCandidate, source: string): RecipeDraft {
  const has = (value: string | number | null, quote: string | null) => verifiedCandidateValue(source, value, quote);
  const ingredients = candidate.ingredients.flatMap((item) => {
    if (!verifyQuote(source, item.quote) || !verifyQuote(item.quote, item.text)) return [];
    const parsed = parseIngredientLine(item.text);
    return [{ ...parsed, name: parsed.name.slice(0, 300), originalText: parsed.originalText.slice(0, 500), preparation: null, ambiguous: item.uncertain }];
  });
  const instructions = candidate.instructions.flatMap((item) => (
    verifyQuote(source, item.quote) && verifyQuote(item.quote, item.text)
      ? [{ text: item.text.slice(0, 4000), durationMinutes: null, originalText: item.text.slice(0, 4000) }]
      : []
  ));
  return RecipeDraftSchema.parse({
    title: has(candidate.title.value, candidate.title.quote) ? candidate.title.value?.slice(0, 200) ?? null : null,
    description: has(candidate.description.value, candidate.description.quote) ? candidate.description.value?.slice(0, 4000) ?? null : null,
    ingredients,
    instructions,
    prepTimeMinutes: has(candidate.prepTimeMinutes.value, candidate.prepTimeMinutes.quote) ? candidate.prepTimeMinutes.value : null,
    cookTimeMinutes: has(candidate.cookTimeMinutes.value, candidate.cookTimeMinutes.quote) ? candidate.cookTimeMinutes.value : null,
    totalTimeMinutes: has(candidate.totalTimeMinutes.value, candidate.totalTimeMinutes.quote) ? candidate.totalTimeMinutes.value : null,
    servings: has(candidate.servings.value, candidate.servings.quote) ? candidate.servings.value : null,
    cuisine: has(candidate.cuisine.value, candidate.cuisine.quote) ? candidate.cuisine.value?.slice(0, 100) ?? null : null,
    category: candidate.categories.find((item) => verifyQuote(source, item.quote) && verifyQuote(item.quote, item.value))?.value.slice(0, 100) ?? null,
    dietaryLabels: candidate.dietaryLabels
      .filter((item) => verifyQuote(source, item.quote) && verifyQuote(item.quote, item.value))
      .map((item) => item.value),
    tags: [],
  });
}

function mergeDrafts(primary: RecipeDraft, fallback: RecipeDraft): RecipeDraft {
  const ingredients = [...primary.ingredients];
  for (const item of fallback.ingredients) {
    if (!ingredients.some((existing) => (existing.originalText ?? existing.name) === (item.originalText ?? item.name))) {
      ingredients.push(item);
    }
  }
  const instructions = [...primary.instructions];
  for (const item of fallback.instructions) {
    if (!instructions.some((existing) => existing.text === item.text)) instructions.push(item);
  }
  return RecipeDraftSchema.parse({
    title: primary.title ?? fallback.title,
    description: primary.description ?? fallback.description,
    ingredients,
    instructions,
    prepTimeMinutes: primary.prepTimeMinutes ?? fallback.prepTimeMinutes,
    cookTimeMinutes: primary.cookTimeMinutes ?? fallback.cookTimeMinutes,
    totalTimeMinutes: primary.totalTimeMinutes ?? fallback.totalTimeMinutes,
    servings: primary.servings ?? fallback.servings,
    cuisine: primary.cuisine ?? fallback.cuisine,
    category: primary.category ?? fallback.category,
    dietaryLabels: [...new Set([...primary.dietaryLabels, ...fallback.dietaryLabels])],
    tags: [...new Set([...primary.tags, ...fallback.tags])],
  });
}

function aiEvidence(candidate: AiCandidate, source: string): ImportEvidence["fields"] {
  const fields: NonNullable<ImportEvidence["fields"]> = [];
  const scalar = (field: string, value: string | number | null, quote: string | null) => {
    if (verifiedCandidateValue(source, value, quote)) fields.push({ field, value: String(value), sourceExcerpt: quote! });
  };
  scalar("title", candidate.title.value, candidate.title.quote);
  scalar("description", candidate.description.value, candidate.description.quote);
  scalar("prepTimeMinutes", candidate.prepTimeMinutes.value, candidate.prepTimeMinutes.quote);
  scalar("cookTimeMinutes", candidate.cookTimeMinutes.value, candidate.cookTimeMinutes.quote);
  scalar("totalTimeMinutes", candidate.totalTimeMinutes.value, candidate.totalTimeMinutes.quote);
  scalar("servings", candidate.servings.value, candidate.servings.quote);
  scalar("cuisine", candidate.cuisine.value, candidate.cuisine.quote);
  candidate.ingredients.forEach((item, index) => {
    if (verifyQuote(source, item.quote) && verifyQuote(item.quote, item.text)) {
      fields.push({ field: `ingredients.${index}`, value: item.text, sourceExcerpt: item.quote });
    }
  });
  candidate.instructions.forEach((item, index) => {
    if (verifyQuote(source, item.quote) && verifyQuote(item.quote, item.text)) {
      fields.push({ field: `instructions.${index}`, value: item.text, sourceExcerpt: item.quote });
    }
  });
  candidate.categories.forEach((item, index) => {
    if (verifyQuote(source, item.quote) && verifyQuote(item.quote, item.value)) {
      fields.push({ field: `categories.${index}`, value: item.value, sourceExcerpt: item.quote });
    }
  });
  candidate.dietaryLabels.forEach((item, index) => {
    if (verifyQuote(source, item.quote) && verifyQuote(item.quote, item.value)) {
      fields.push({ field: `dietaryLabels.${index}`, value: item.value, sourceExcerpt: item.quote });
    }
  });
  return fields;
}

export function parseRecipeJsonLd(scripts: string[]): StructuredExtraction {
  for (const raw of scripts.slice(0, 50)) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      const node = recipeNodes(parsed)[0];
      if (!node) continue;
      const draft = draftFromSchema(node);
      const fields: StructuredExtraction["fields"] = [];
      if (draft.title) fields.push({ field: "title", value: draft.title, sourceExcerpt: draft.title });
      if (draft.description) fields.push({ field: "description", value: draft.description, sourceExcerpt: draft.description });
      draft.ingredients.forEach((item, index) => {
        fields.push({ field: `ingredients.${index}`, value: item.originalText ?? item.name, sourceExcerpt: item.originalText ?? item.name });
      });
      draft.instructions.forEach((item, index) => {
        fields.push({ field: `instructions.${index}`, value: item.text, sourceExcerpt: item.originalText ?? item.text });
      });
      const scalarEvidence: Array<[string, unknown, unknown]> = [
        ["prepTimeMinutes", node.prepTime, draft.prepTimeMinutes],
        ["cookTimeMinutes", node.cookTime, draft.cookTimeMinutes],
        ["totalTimeMinutes", node.totalTime, draft.totalTimeMinutes],
        ["servings", node.recipeYield, draft.servings],
        ["cuisine", node.recipeCuisine, draft.cuisine],
        ["category", node.recipeCategory, draft.category],
        ["dietaryLabels", node.suitableForDiet, draft.dietaryLabels.join(", ")],
        ["tags", node.keywords, draft.tags.join(", ")],
      ];
      for (const [field, rawValue, extractedValue] of scalarEvidence) {
        const sourceExcerpt = text(rawValue);
        if (sourceExcerpt && extractedValue !== null && extractedValue !== "") {
          fields.push({ field, value: String(extractedValue), sourceExcerpt });
        }
      }
      return { draft, fields };
    } catch {
      continue;
    }
  }
  return { draft: null, fields: [] };
}

export async function extractRecipeFromText(sourceText: string, providedTitle: string | null = null) {
  const candidate = await extractWithAi(sourceText, { title: providedTitle, description: null });
  const draft = candidate
    ? applyAiCandidate(candidate, sourceText)
    : RecipeDraftSchema.parse({
      title: null,
      description: null,
      ingredients: [],
      instructions: [],
      prepTimeMinutes: null,
      cookTimeMinutes: null,
      totalTimeMinutes: null,
      servings: null,
      cuisine: null,
      category: null,
      dietaryLabels: [],
      tags: [],
    });
  if (providedTitle?.trim()) draft.title = providedTitle.trim().slice(0, 200);
  return {
    draft,
    evidence: { fields: candidate ? aiEvidence(candidate, sourceText) ?? [] : [] },
    status: draft.ingredients.length > 0 && draft.instructions.length > 0 ? "completed" as const : "partially_completed" as const,
  };
}

export async function extractRecipeFromUrl(input: string): Promise<ImportResult> {
  const validatedUrl = validateImportUrl(input);
  const sourceAdapter = getSourceAdapter(validatedUrl.hostname);
  if (sourceAdapter.platform !== "website") {
    const acquisition = await acquireVideoFromUrl(validatedUrl.toString(), { maxBytes: getVideoMaxBytes() });
    if (acquisition.status !== "video_available") {
      throw new ImportError(
        "We found your video, but this platform doesn't allow us to access its video file directly. Upload the video to extract the recipe.",
        "video_upload_required",
      );
    }
    const videoResult = await extractRecipeFromVideo(acquisition.source);
    const { metadata } = acquisition.source;
    return {
      draft: videoResult.draft,
      finalUrl: validatedUrl.toString(),
      sourcePlatform: sourceAdapter.platform,
      sourceTitle: metadata.title,
      creatorName: metadata.creatorName,
      attribution: metadata.creatorName ? `Originally shared by ${metadata.creatorName}` : null,
      evidence: {
        title: metadata.title ?? undefined,
        description: metadata.description ?? undefined,
        ingredients: videoResult.draft.ingredients.map((item) => item.originalText ?? item.name),
        instructions: videoResult.draft.instructions.map((item) => item.originalText ?? item.text),
        structuredDataFound: false,
        fields: videoResult.evidence.fields,
      },
      status: videoResult.status,
    };
  }

  const page = await fetchPublicPage(input, { beforeRequest: createRobotsPolicyChecker() });
  const document = parse(page.html, { scriptingEnabled: false }) as unknown as HtmlNode;
  const jsonLd: string[] = [];
  let titleNode: HtmlNode | undefined;
  visit(document, (node) => {
    if (node.tagName === "script" && attribute(node, "type")?.toLowerCase() === "application/ld+json") {
      jsonLd.push(textContent(node));
    }
    if (!titleNode && node.tagName === "title") titleNode = node;
  });
  const titleText = titleNode ? textContent(titleNode).trim() || null : null;
  const sourceTitle = (firstMeta(document, "property", "og:title") || titleText)?.slice(0, 200) ?? null;
  const creatorName = (firstMeta(document, "name", "author") || firstMeta(document, "property", "article:author"))?.slice(0, 200) ?? null;
  const description = (firstMeta(document, "name", "description") || firstMeta(document, "property", "og:description"))?.slice(0, 4000) ?? null;
  const evidence: ImportEvidence = { title: sourceTitle ?? undefined, description: description ?? undefined, structuredDataFound: false };
  const structured = parseRecipeJsonLd(jsonLd);
  let draft = structured.draft;
  if (draft) {
    evidence.structuredDataFound = true;
    evidence.ingredients = draft.ingredients.map((item) => item.originalText ?? item.name);
    evidence.instructions = draft.instructions.map((item) => item.originalText ?? item.text);
    evidence.fields = structured.fields;
  }

  const pageText = textContent(document, true).replace(/\s+/g, " ").trim().slice(0, 40_000);
  if (!draft || !hasUsefulData(draft)) {
    const candidate = await extractWithAi(pageText, { title: sourceTitle, description });
    if (candidate) {
      const aiDraft = applyAiCandidate(candidate, pageText);
      if (hasUsefulData(aiDraft)) {
        draft = draft ? mergeDrafts(draft, aiDraft) : aiDraft;
        evidence.fields = [...(evidence.fields ?? []), ...(aiEvidence(candidate, pageText) ?? [])];
      }
    }
  }

  if (!draft) {
    draft = RecipeDraftSchema.parse({
      title: sourceTitle,
      description,
      ingredients: [],
      instructions: [],
      prepTimeMinutes: null,
      cookTimeMinutes: null,
      totalTimeMinutes: null,
      servings: null,
      cuisine: null,
      category: null,
      dietaryLabels: [],
      tags: [],
    });
  } else {
    draft = RecipeDraftSchema.parse({
      ...draft,
      title: draft.title ?? sourceTitle,
      description: draft.description ?? description,
    });
  }

  if (!hasUsefulData(draft)) {
    throw new ImportError("We couldn't find recipe details on this page. Add it manually instead.", "no_recipe_found");
  }

  const adapter = getSourceAdapter(new URL(page.finalUrl).hostname);
  return {
    draft,
    finalUrl: page.finalUrl,
    sourcePlatform: adapter.platform,
    sourceTitle,
    creatorName,
    attribution: creatorName ? `Originally shared by ${creatorName}` : null,
    evidence,
    status: draft.ingredients.length > 0 && draft.instructions.length > 0 ? "completed" : "partially_completed",
  };
}

export function safeImportError(error: unknown) {
  if (error instanceof ImportError) return { code: error.code, message: error.message };
  return { code: "internal_error", message: "We couldn't extract this recipe. You can still add it manually." };
}
