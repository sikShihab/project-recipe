import { z } from "zod";

const optionalText = z.string().trim().max(4000).nullable().default(null);
const optionalMinutes = z.number().int().min(0).max(10080).nullable().default(null);

export const IngredientSchema = z.object({
  name: z.string().trim().min(1).max(300),
  quantity: z.number().positive().max(100000).nullable().default(null),
  unit: z.string().trim().max(80).nullable().default(null),
  preparation: z.string().trim().max(300).nullable().default(null),
  originalText: z.string().trim().max(500).nullable().default(null),
  ambiguous: z.boolean().default(false),
});

export const InstructionSchema = z.object({
  text: z.string().trim().min(1).max(4000),
  durationMinutes: optionalMinutes,
  originalText: z.string().trim().max(4000).nullable().default(null),
});

export const RecipeDraftSchema = z.object({
  title: z.string().trim().min(1).max(200).nullable().default(null),
  description: optionalText,
  ingredients: z.array(IngredientSchema).max(120).default([]),
  instructions: z.array(InstructionSchema).max(100).default([]),
  prepTimeMinutes: optionalMinutes,
  cookTimeMinutes: optionalMinutes,
  totalTimeMinutes: optionalMinutes,
  servings: z.number().positive().max(10000).nullable().default(null),
  cuisine: z.string().trim().max(100).nullable().default(null),
  category: z.string().trim().max(100).nullable().default(null),
  dietaryLabels: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  tags: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
}).strict();

export const RecipeInputSchema = RecipeDraftSchema.extend({
  notes: z.string().trim().max(20000).nullable().default(null),
  difficulty: z.enum(["easy", "medium", "hard"]).nullable().default(null),
  sourceUrl: z.string().url().max(2048).refine((value) => ["http:", "https:"].includes(new URL(value).protocol)).nullable().default(null),
  creatorName: z.string().trim().max(200).nullable().default(null),
  attribution: z.string().trim().max(500).nullable().default(null),
}).strict();

export type RecipeDraft = z.infer<typeof RecipeDraftSchema>;
export type RecipeIngredient = z.infer<typeof IngredientSchema>;
export type RecipeInstruction = z.infer<typeof InstructionSchema>;
export type RecipeInput = z.infer<typeof RecipeInputSchema>;

export const AiCandidateSchema = z.object({
  title: z.object({ value: z.string().nullable(), quote: z.string().nullable(), uncertain: z.boolean() }),
  description: z.object({ value: z.string().nullable(), quote: z.string().nullable(), uncertain: z.boolean() }),
  ingredients: z.array(z.object({
    text: z.string(),
    quote: z.string(),
    uncertain: z.boolean(),
  })).max(120),
  instructions: z.array(z.object({
    text: z.string(),
    quote: z.string(),
    uncertain: z.boolean(),
  })).max(100),
  prepTimeMinutes: z.object({ value: z.number().int().nullable(), quote: z.string().nullable(), uncertain: z.boolean() }),
  cookTimeMinutes: z.object({ value: z.number().int().nullable(), quote: z.string().nullable(), uncertain: z.boolean() }),
  totalTimeMinutes: z.object({ value: z.number().int().nullable(), quote: z.string().nullable(), uncertain: z.boolean() }),
  servings: z.object({ value: z.number().positive().nullable(), quote: z.string().nullable(), uncertain: z.boolean() }),
  cuisine: z.object({ value: z.string().nullable(), quote: z.string().nullable(), uncertain: z.boolean() }),
  categories: z.array(z.object({ value: z.string(), quote: z.string(), uncertain: z.boolean() })).max(20),
  dietaryLabels: z.array(z.object({ value: z.string(), quote: z.string(), uncertain: z.boolean() })).max(30),
}).strict();

export type AiCandidate = z.infer<typeof AiCandidateSchema>;
