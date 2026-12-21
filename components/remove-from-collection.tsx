"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

export function RemoveFromCollection({ collectionId, recipeId }: { collectionId: string; recipeId: string }) {
  const router = useRouter();
  const [error, setError] = useState("");

  async function remove() {
    const response = await fetch(`/api/collections/${collectionId}/recipes`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipeId }),
    });
    if (!response.ok) setError("Could not remove recipe.");
    else router.refresh();
  }

  return <div className="mt-2 flex items-center justify-between">
    {error ? <span role="alert" className="text-xs text-red-800">{error}</span> : <span className="text-xs text-muted">In this collection</span>}
    <Button size="sm" variant="ghost" onClick={remove}><X size={14} /> Remove</Button>
  </div>;
}
