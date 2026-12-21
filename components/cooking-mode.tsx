"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Clock3, TimerReset } from "lucide-react";
import type { RecipeRow } from "@/lib/recipes/data";
import { Button } from "@/components/ui/button";

export function CookingMode({ recipe }: { recipe: RecipeRow }) {
  const steps = recipe.recipe_instructions ?? [];
  const ingredients = recipe.recipe_ingredients ?? [];
  const [step, setStep] = useState(0);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [timerMinutes, setTimerMinutes] = useState("");
  const [timerMessage, setTimerMessage] = useState("");
  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);

  useEffect(() => {
    if (secondsRemaining === null || secondsRemaining <= 0) return;
    const timer = window.setTimeout(() => setSecondsRemaining(secondsRemaining - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsRemaining]);

  function startTimer() {
    const minutes = Number(timerMinutes);
    if (!Number.isFinite(minutes) || minutes <= 0 || minutes > 240) {
      setTimerMessage("Enter a timer between 1 and 240 minutes.");
      return;
    }
    setSecondsRemaining(minutes * 60);
    setTimerMessage(`Timer started for ${minutes} minutes.`);
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
      <section>
        <div className="mb-7 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-forest">Cooking mode · Step {steps.length ? step + 1 : 0} of {steps.length}</p>
            <h1 className="editorial-title mt-2 text-3xl sm:text-4xl">{recipe.title || "Untitled recipe"}</h1>
          </div>
          <Link href={`/recipes/${recipe.id}`} className="text-sm text-muted underline underline-offset-4">Exit</Link>
        </div>
        <div className="min-h-[270px] rounded-xl border border-line bg-surface p-6 sm:p-10">
          <p className="editorial-title text-5xl text-forest/30">{String(step + 1).padStart(2, "0")}</p>
          <p className="mt-7 max-w-3xl text-2xl leading-relaxed sm:text-3xl">
            {steps[step]?.instruction ?? "There are no instructions yet. Add a method to this recipe before you start cooking."}
          </p>
          {steps[step]?.duration_minutes ? <p className="mt-5 flex items-center gap-2 text-sm text-muted"><Clock3 size={16} />About {steps[step].duration_minutes} minutes</p> : null}
        </div>
        <div className="mt-4 flex justify-between">
          <Button variant="secondary" disabled={step <= 0} onClick={() => setStep(Math.max(0, step - 1))}><ArrowLeft size={16} /> Previous</Button>
          <Button disabled={step >= steps.length - 1} onClick={() => setStep(Math.min(steps.length - 1, step + 1))}>{step === steps.length - 1 ? "All done" : "Next step"} <ArrowRight size={16} /></Button>
        </div>
      </section>
      <aside className="space-y-5">
        <section className="rounded-lg border border-line bg-surface p-5">
          <h2 className="editorial-title text-xl">Ingredients</h2>
          <ul className="mt-4 space-y-3">
            {ingredients.map((item) => (
              <li key={item.id}>
                <label className="flex cursor-pointer items-start gap-3 text-sm leading-5">
                  <input className="mt-1 size-4 accent-[#355744]" type="checkbox" checked={Boolean(checked[item.id])} onChange={(event) => setChecked({ ...checked, [item.id]: event.target.checked })} />
                  <span className={checked[item.id] ? "text-muted line-through" : ""}>{item.quantity != null ? `${item.quantity} ${item.unit ?? ""} ` : ""}{item.name}</span>
                </label>
              </li>
            ))}
            {!ingredients.length && <li className="text-sm text-muted">No ingredients added yet.</li>}
          </ul>
        </section>
        <section className="rounded-lg border border-line bg-surface p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold"><TimerReset size={16} /> Quick timer</h2>
          <div className="mt-3 flex gap-2">
            <input aria-label="Timer minutes" className="focus-ring min-h-10 w-full rounded-md border border-line px-3 text-sm" type="number" min="1" max="240" value={timerMinutes} onChange={(event) => setTimerMinutes(event.target.value)} placeholder="Minutes" />
            <Button size="sm" variant="secondary" onClick={startTimer}>Start</Button>
          </div>
          {timerMessage && <p role="status" className="mt-3 text-xs text-muted">{secondsRemaining === 0 ? "Your timer is up." : timerMessage}{secondsRemaining !== null && secondsRemaining > 0 && ` ${Math.floor(secondsRemaining / 60)}:${String(secondsRemaining % 60).padStart(2, "0")} remaining`}</p>}
        </section>
      </aside>
    </div>
  );
}
