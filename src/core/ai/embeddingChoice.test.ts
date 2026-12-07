import { describe, expect, it } from "vitest";
import { choixEmbedding, estModeleEmbedding } from "./embeddingChoice";

describe("estModeleEmbedding", () => {
  it.each(["bge-m3", "text-embedding-bge-m3", "text-embedding-3-small", "mistral-embed", "multilingual-e5-large", "Qwen3-Embedding-0.6B-GGUF", "all-MiniLM-L6-v2", "gte-large"])("reconnaît %s", (m) => {
    expect(estModeleEmbedding(m)).toBe(true);
  });
  it.each(["gemma-4-e4b-uncensored", "qwen3-8b", "mistral-large-latest", "llama-3.1-8b-instruct"])("écarte %s", (m) => {
    expect(estModeleEmbedding(m)).toBe(false);
  });
});

describe("choixEmbedding", () => {
  const pc = { id: "pc", models: ["gemma-4-e4b", "bge-m3"], updatedAt: "2026-12-01" };
  const mistral = { id: "mi", models: ["mistral-small", "mistral-embed"], updatedAt: "2026-12-02" };
  const nu = { id: "nu", models: ["gemma"], updatedAt: "2026-12-03" };

  it("prend d'abord le fournisseur du récit", () => {
    expect(choixEmbedding([mistral, pc], { providerId: "pc", model: "gemma-4-e4b" })).toEqual({ providerId: "pc", model: "bge-m3" });
  });
  it("sinon le premier fournisseur qui en déclare un", () => {
    expect(choixEmbedding([nu, mistral, pc], { providerId: "nu", model: "gemma" })).toEqual({ providerId: "mi", model: "mistral-embed" });
  });
  it("rend null quand aucun modèle d'embedding n'est déclaré", () => {
    expect(choixEmbedding([nu], null)).toBeNull();
  });
});
