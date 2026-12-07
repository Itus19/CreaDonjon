import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * V3.2-265 — le registre des migrations ne retient que le numéro : deux
 * fichiers au même numéro, l'un est marqué appliqué et l'autre jamais, et
 * `supabase db reset` échoue sur une base neuve (constaté avec
 * `20261108120000`, renommé en `20261108120001_player_save_requests`).
 */
describe("supabase/migrations", () => {
  const fichiers = readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql"));

  it("chaque fichier s'appelle AAAAMMJJHHMMSS_nom.sql", () => {
    expect(fichiers.filter((f) => !/^\d{14}_[a-z0-9_]+\.sql$/.test(f))).toEqual([]);
  });

  it("aucun numéro n'est porté par deux fichiers", () => {
    const numeros = fichiers.map((f) => f.slice(0, 14));
    expect(numeros.filter((n, i) => numeros.indexOf(n) !== i)).toEqual([]);
  });
});
