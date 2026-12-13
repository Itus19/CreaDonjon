import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { zEffectsBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import type { IncantationPnj } from "@/src/core/rules/npcSpells";

/** V4-114 (C18) — un PNJ lance Injonction ou Confusion : l'ordre qu'il choisit part par la variante, et l'effet qui porte la conduite revient au tour des PNJ. */

let des: number[] = [];
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: (max: number) => Math.min(max, des.shift() ?? 1) - 1 } }));

const { resoudreSortDePnj, sortsJouables } = await import("./npcSpellCasting");
type Mecanique = Parameters<typeof resoudreSortDePnj>[0]["mecanique"];

const SORTS = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/spell-effects-2024.json"), "utf-8")) as Record<string, { payload?: unknown }>;
const mecanique = (key: string, nom: string, niveau: number): Mecanique => ({
  key,
  nom,
  niveau,
  genre: "save",
  sauvegarde: { caracteristique: "wis", surReussite: "none" },
  typeDegats: undefined,
  impose: key === "suggestion",
  effets: zEffectsBlockData.parse(SORTS[key]?.payload),
  scaling: undefined,
  zone: null,
  ...(key !== "command" ? { concentration: true } : {}),
});
const pretre: IncantationPnj = { caracteristique: "wis", dd: 13, bonusAttaque: null, sorts: [{ key: "command", nom: "Command", usages: 3, niveauLance: null }, { key: "confusion", nom: "Confusion", usages: 1, niveauLance: null }] };
const ysolde = { id: "pj", label: "Ysolde", ac: 15, bonusSauvegarde: () => 0 };

beforeEach(() => {
  des = [];
});

describe("sortsJouables — V4-114, un sort de conduite", () => {
  it("se joue, marqué comme tel, sans dégâts", () => {
    const m = new Map([
      ["command", mecanique("command", "Injonction", 1)],
      ["confusion", mecanique("confusion", "Confusion", 4)],
    ]);
    expect(sortsJouables(pretre, m, {})).toEqual([
      { key: "command", usages: 3, utilises: 0, moyenne: 0, impose: false, conduite: true },
      { key: "confusion", usages: 1, utilises: 0, moyenne: 0, impose: false, conduite: true },
    ]);
  });
});

describe("resoudreSortDePnj — V4-114, l'ordre part par la variante", () => {
  it("Injonction « À terre » ratée : l'effet qui porte l'ordre revient, porteur = la cible", () => {
    des = [2];
    const lance = resoudreSortDePnj({ lanceur: "Le prêtre", cibles: [ysolde], incantation: pretre, mecanique: mecanique("command", "Injonction", 1), niveauLance: null, nomVu: "Injonction", modIncantation: 3, variante: "grovel" });
    expect(lance.ratees).toEqual(["pj"]);
    expect(lance.conduites?.map((c) => [c.bearer, c.conduct?.order])).toEqual([["pj", "grovel"]]);
    expect(lance.faits[0]).toContain("« À terre »");
  });
  it("réussie : aucune conduite", () => {
    des = [19];
    const lance = resoudreSortDePnj({ lanceur: "Le prêtre", cibles: [ysolde], incantation: pretre, mecanique: mecanique("command", "Injonction", 1), niveauLance: null, nomVu: null, modIncantation: 3, variante: "flee" });
    expect(lance.conduites ?? []).toEqual([]);
    // L’ordre se prononce à voix haute : il s’entend, même quand il ne prend pas.
    expect(lance.faits[0]).toContain("« Fuis »");
  });
  it("Confusion ratée : la table d10 revient, sans ordre choisi", () => {
    des = [2];
    const lance = resoudreSortDePnj({ lanceur: "Le prêtre", cibles: [ysolde], incantation: pretre, mecanique: mecanique("confusion", "Confusion", 4), niveauLance: null, nomVu: null, modIncantation: 3 });
    expect(lance.conduites?.[0]?.conduct?.table?.die).toBe(10);
  });
});

describe("resoudreSortDePnj — V4-180, Domination en combat", () => {
  it("la cible qu'il combat jette deux d20 et garde le meilleur", () => {
    des = [2, 18];
    const lance = resoudreSortDePnj({ lanceur: "Le prêtre", cibles: [ysolde], incantation: pretre, mecanique: mecanique("dominate-person", "Domination", 5), niveauLance: null, nomVu: null, modIncantation: 3 });
    expect(lance.ratees).toEqual([]);
    expect(lance.conduites ?? []).toEqual([]);
  });
  it("Injonction, sans la mention : un seul d20", () => {
    des = [2, 18];
    const lance = resoudreSortDePnj({ lanceur: "Le prêtre", cibles: [ysolde], incantation: pretre, mecanique: mecanique("command", "Injonction", 1), niveauLance: null, nomVu: null, modIncantation: 3, variante: "grovel" });
    expect(lance.ratees).toEqual(["pj"]);
  });
});
