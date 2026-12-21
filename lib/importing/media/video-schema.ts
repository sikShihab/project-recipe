import { z } from "zod";

export const VideoEvidenceSchema = z.object({
  kind: z.enum(["spoken", "on_screen", "visual"]),
  excerpt: z.string().trim().min(1).max(1000),
  timestampSeconds: z.number().finite().min(0).nullable(),
}).strict();

const TextValueSchema = z.object({
  value: z.string().trim().max(4000).nullable(),
  evidence: VideoEvidenceSchema.nullable(),
}).strict();

const NumberValueSchema = z.object({
  value: z.number().finite().nullable(),
  evidence: VideoEvidenceSchema.nullable(),
}).strict();

export const VideoRecipeCandidateSchema = z.object({
  title: TextValueSchema,
  description: TextValueSchema,
  ingredients: z.array(z.object({
    name: z.string().trim().min(1).max(300),
    quantity: z.number().positive().max(100000).nullable(),
    unit: z.string().trim().max(80).nullable(),
    preparation: z.string().trim().max(300).nullable(),
    evidence: VideoEvidenceSchema,
  }).strict()).max(120),
  instructions: z.array(z.object({
    text: z.string().trim().min(1).max(4000),
    durationMinutes: z.number().int().min(0).max(10080).nullable(),
    evidence: VideoEvidenceSchema,
  }).strict()).max(100),
  prepTimeMinutes: NumberValueSchema,
  cookTimeMinutes: NumberValueSchema,
  totalTimeMinutes: NumberValueSchema,
  servings: NumberValueSchema,
  cuisine: TextValueSchema,
  category: TextValueSchema,
  dietaryLabels: z.array(z.object({ value: z.string().trim().min(1).max(60), evidence: VideoEvidenceSchema }).strict()).max(30),
  tags: z.array(z.object({ value: z.string().trim().min(1).max(60), evidence: VideoEvidenceSchema }).strict()).max(30),
}).strict();

export type VideoRecipeCandidate = z.infer<typeof VideoRecipeCandidateSchema>;
export type VideoEvidence = z.infer<typeof VideoEvidenceSchema>;