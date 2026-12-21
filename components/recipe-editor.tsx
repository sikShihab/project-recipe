"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import type { RecipeRow } from "@/lib/recipes/data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type IngredientForm = { name: string; quantity: string; unit: string; originalText: string; ambiguous: boolean };
type InstructionForm = { text: string };

function initialIngredients(recipe?: RecipeRow): IngredientForm[] {
  return recipe?.recipe_ingredients?.length
    ? recipe.recipe_ingredients.map((item) => ({
      name: item.name, quantity: item.quantity?.toString() ?? "", unit: item.unit ?? "",
      originalText: item.original_text ?? "", ambiguous: item.is_ambiguous,
    }))
    : [{ name: "", quantity: "", unit: "", originalText: "", ambiguous: false }];
}

function initialInstructions(recipe?: RecipeRow): InstructionForm[] {
  return recipe?.recipe_instructions?.length
    ? recipe.recipe_instructions.map((item) => ({ text: item.instruction }))
    : [{ text: "" }];
}

export function RecipeEditor({ recipe }: { recipe?: RecipeRow }) {
  const router = useRouter();
  const [ingredients, setIngredients] = useState(initialIngredients(recipe));
  const [instructions, setInstructions] = useState(initialInstructions(recipe));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const body = {
      title: String(form.get("title") ?? "").trim() || null,
      description: String(form.get("description") ?? "").trim() || null,
      prepTimeMinutes: numberOrNull(form.get("prepTimeMinutes")),
      cookTimeMinutes: numberOrNull(form.get("cookTimeMinutes")),
      totalTimeMinutes: numberOrNull(form.get("totalTimeMinutes")),
      servings: numberOrNull(form.get("servings")),
      cuisine: String(form.get("cuisine") ?? "").trim() || null,
      category: String(form.get("category") ?? "").trim() || null,
      notes: String(form.get("notes") ?? "").trim() || null,
      difficulty: String(form.get("difficulty") ?? "") || null,
      sourceUrl: String(form.get("sourceUrl") ?? "").trim() || null,
      creatorName: String(form.get("creatorName") ?? "").trim() || null,
      attribution: String(form.get("attribution") ?? "").trim() || null,
      dietaryLabels: String(form.get("dietaryLabels") ?? "").split(",").map((item) => item.trim()).filter(Boolean),
      tags: String(form.get("tags") ?? "").split(",").map((item) => item.trim()).filter(Boolean),
      ingredients: ingredients.filter((item) => item.name.trim()).map((item) => ({
        name: item.name.trim(),
        quantity: numberOrNull(item.quantity),
        unit: item.unit.trim() || null,
        preparation: null,
        originalText: item.originalText.trim() || null,
        ambiguous: item.ambiguous || !item.quantity.trim(),
      })),
      instructions: instructions.filter((item) => item.text.trim()).map((item) => ({ text: item.text.trim() })),
    };

    try {
      const response = await fetch(recipe ? `/api/recipes/${recipe.id}` : "/api/recipes", {
        method: recipe ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json() as { recipe?: { id: string }; error?: { message?: string } };
      if (!response.ok || !result.recipe) throw new Error(result.error?.message ?? "The recipe could not be saved.");
      router.push(`/recipes/${result.recipe.id}`);
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The recipe could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-3xl">
      <Link href={recipe ? `/recipes/${recipe.id}` : "/cookbook"} className="mb-7 inline-flex items-center gap-2 text-sm text-muted hover:text-ink"><ArrowLeft size={16} /> Back</Link>
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest">{recipe ? "Edit recipe" : "Your recipe"}</p>
        <h1 className="editorial-title mt-2 text-4xl sm:text-5xl">{recipe ? "Make it yours." : "A recipe worth keeping."}</h1>
        <p className="mt-3 text-sm text-muted">Private by default. You can publish it later when you are ready.</p>
      </div>

      {recipe?.import_status === "partially_completed" && (
        <div role="status" className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-semibold">This import is incomplete.</p>
          <p className="mt-1">We saved the details we could verify, but the source did not provide a reliable ingredient list or method. Add those details yourself before saving. We have not guessed or invented them.</p>
        </div>
      )}

      <section className="space-y-5 rounded-lg border border-line bg-surface p-5 sm:p-7">
        <Field label="Recipe title" required><Input name="title" defaultValue={recipe?.title ?? ""} placeholder="e.g. Sunday tomato sauce" required /></Field>
        <Field label="A few words about it"><Textarea name="description" defaultValue={recipe?.description ?? ""} placeholder="What makes this recipe worth remembering?" /></Field>
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="Prep time (minutes)"><Input name="prepTimeMinutes" type="number" min="0" defaultValue={recipe?.prep_time_minutes ?? ""} /></Field>
          <Field label="Cook time (minutes)"><Input name="cookTimeMinutes" type="number" min="0" defaultValue={recipe?.cook_time_minutes ?? ""} /></Field>
          <Field label="Total time (minutes)"><Input name="totalTimeMinutes" type="number" min="0" defaultValue={recipe?.total_time_minutes ?? ""} /></Field>
          <Field label="Servings"><Input name="servings" type="number" min="0.1" step="any" defaultValue={recipe?.servings ?? ""} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Cuisine"><Input name="cuisine" defaultValue={recipe?.cuisine ?? ""} placeholder="Italian" /></Field>
          <Field label="Category"><Input name="category" defaultValue={recipe?.category ?? ""} placeholder="Dinner" /></Field>
          <Field label="Difficulty">
            <select name="difficulty" defaultValue={recipe?.difficulty ?? ""} className="focus-ring min-h-11 w-full rounded-md border border-line bg-surface px-3 text-sm">
              <option value="">Not specified</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
            </select>
          </Field>
        </div>
        <Field label="Dietary labels (comma-separated)"><Input name="dietaryLabels" defaultValue={recipe?.dietary_labels.join(", ") ?? ""} placeholder="Vegetarian, dairy-free" /></Field>
        <Field label="Tags (comma-separated)"><Input name="tags" defaultValue={recipe?.tags.join(", ") ?? ""} placeholder="weeknight, family" /></Field>
      </section>

      <section className="mt-6 rounded-lg border border-line bg-surface p-5 sm:p-7">
        <div className="mb-5 flex items-center justify-between">
          <div><h2 className="editorial-title text-2xl">Ingredients</h2><p className="mt-1 text-xs text-muted">Leave quantity or unit blank if the source does not say.</p></div>
          <Button type="button" variant="secondary" size="sm" onClick={() => setIngredients([...ingredients, { name: "", quantity: "", unit: "", originalText: "", ambiguous: false }])}><Plus size={15} /> Add</Button>
        </div>
        <div className="space-y-3">
          {ingredients.map((item, index) => (
            <div key={index} className="grid gap-2 sm:grid-cols-[1fr_100px_130px_40px]">
              <Input aria-label={`Ingredient ${index + 1}`} placeholder="Ingredient" value={item.name} onChange={(event) => updateAt(setIngredients, ingredients, index, "name", event.target.value)} />
              <Input aria-label={`Quantity ${index + 1}`} placeholder="Qty" inputMode="decimal" value={item.quantity} onChange={(event) => updateAt(setIngredients, ingredients, index, "quantity", event.target.value)} />
              <Input aria-label={`Unit ${index + 1}`} placeholder="Unit" value={item.unit} onChange={(event) => updateAt(setIngredients, ingredients, index, "unit", event.target.value)} />
              <Button type="button" variant="ghost" aria-label={`Remove ingredient ${index + 1}`} onClick={() => setIngredients(ingredients.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={16} /></Button>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-6 rounded-lg border border-line bg-surface p-5 sm:p-7">
        <div className="mb-5 flex items-center justify-between">
          <div><h2 className="editorial-title text-2xl">Method</h2><p className="mt-1 text-xs text-muted">Add instructions in the order you want to cook them.</p></div>
          <Button type="button" variant="secondary" size="sm" onClick={() => setInstructions([...instructions, { text: "" }])}><Plus size={15} /> Add step</Button>
        </div>
        <div className="space-y-3">
          {instructions.map((item, index) => (
            <div key={index} className="flex gap-3">
              <span className="editorial-title pt-2 text-xl text-forest">{String(index + 1).padStart(2, "0")}</span>
              <Textarea aria-label={`Instruction ${index + 1}`} placeholder="What happens next?" value={item.text} onChange={(event) => updateAt(setInstructions, instructions, index, "text", event.target.value)} />
              <Button type="button" variant="ghost" aria-label={`Remove step ${index + 1}`} onClick={() => setInstructions(instructions.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={16} /></Button>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-6 space-y-4 rounded-lg border border-line bg-surface p-5 sm:p-7">
        <h2 className="editorial-title text-2xl">Source and notes</h2>
        <Field label="Original recipe link"><Input name="sourceUrl" type="url" defaultValue={recipe?.recipe_source_metadata?.[0]?.source_url ?? ""} placeholder="https://" /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Original creator"><Input name="creatorName" defaultValue={recipe?.recipe_source_metadata?.[0]?.creator_name ?? ""} /></Field>
          <Field label="Attribution"><Input name="attribution" defaultValue={recipe?.recipe_source_metadata?.[0]?.attribution ?? ""} /></Field>
        </div>
        <Field label="Your private notes"><Textarea name="notes" defaultValue={recipe?.recipe_private_notes?.[0]?.notes ?? ""} placeholder="What did you change? Who did you make it for?" /></Field>
      </section>

      {error && <p role="alert" className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 pb-12">
        <p className="text-xs text-muted">Your changes are saved privately.</p>
        <Button type="submit" size="lg" disabled={busy}><Save size={16} /> {busy ? "Saving…" : "Save recipe"}</Button>
      </div>
    </form>
  );
}

function Field({ label, children, required = false }: { label: string; children: React.ReactNode; required?: boolean }) {
  return <label className="block space-y-2 text-sm font-medium">{label}{required && <span className="ml-1 text-clay">*</span>}{children}</label>;
}

function numberOrNull(value: FormDataEntryValue | string | null) {
  const parsed = Number(value);
  return value == null || value === "" || !Number.isFinite(parsed) ? null : parsed;
}

function updateAt<T extends object, K extends keyof T>(
  setter: (value: T[]) => void,
  values: T[],
  index: number,
  key: K,
  value: T[K],
) {
  setter(values.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: value } : item));
}
