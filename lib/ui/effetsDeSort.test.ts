import { describe, expect, it } from "vitest";
import spellEffects from "@/data/srd/spell-effects-2024.json";
import { zEffectsBlockData } from "@/src/core/schemas/rule-blocks/spellBlocks";
import { brouillonVersEffetsDeSort, effetsDeSortDepuisProposition, effetsDeSortVersBrouillon } from "./effetsDeSort";
import { memeDonnee } from "@/src/core/rules/editeurDeFiche";

const NOMS: Record<string, string> = { poisoned: "Empoisonné", prone: "À terre", frightened: "Effrayé", charmed: "Charmé", restrained: "Entravé", blinded: "Aveuglé" };

/** `1d4` s'écrit `count: 1` ou `count: {op: "num", value: 1}` : même formule. */
function sansNombresEnNoeud(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sansNombresEnNoeud);
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (o.op === "dice") {
      const n = (x: unknown) => (x && typeof x === "object" && (x as { op?: string }).op === "num" ? (x as { value: number }).value : sansNombresEnNoeud(x));
      return { ...o, count: n(o.count), faces: n(o.faces) };
    }
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, sansNombresEnNoeud(x)]));
  }
  return v;
}

function allerRetour(payload: unknown) {
  const data = zEffectsBlockData.parse(payload);
  const { brouillon, activation, conserve } = effetsDeSortVersBrouillon(data);
  return { data, retour: brouillonVersEffetsDeSort(brouillon, activation, conserve, NOMS) };
}

describe("effets d'un sort dans le brouillon de briques", () => {
  it("un sort sans brique n'écrit pas de bloc", () => {
    const { brouillon, activation, conserve } = effetsDeSortVersBrouillon(null);
    expect(brouillonVersEffetsDeSort(brouillon, activation, conserve, NOMS)).toEqual({ ok: true, data: null });
  });

  it("relit et réécrit à l'identique Couteau de glace (attaque, puis sauvegarde à éclaboussure)", () => {
    const { data, retour } = allerRetour((spellEffects as unknown as Record<string, { payload: unknown }>)["ice-knife"].payload);
    expect(retour.ok).toBe(true);
    if (retour.ok) expect(memeDonnee(sansNombresEnNoeud(retour.data), sansNombresEnNoeud(data))).toBe(true);
  });

  it("garde à l'identique les sorts du SRD qui ont des briques", () => {
    const entrees = Object.entries(spellEffects as unknown as Record<string, { payload?: unknown }>).filter(([, v]) => v.payload);
    const differents: string[] = [];
    for (const [cle, v] of entrees) {
      const lu = zEffectsBlockData.safeParse(v.payload);
      if (!lu.success) continue;
      const { retour } = allerRetour(v.payload);
      if (!retour.ok || !memeDonnee(sansNombresEnNoeud(retour.data), sansNombresEnNoeud(lu.data))) differents.push(cle);
    }
    // Ce qui ne revient pas à l'identique est relevé, pour que la liste ne grossisse pas en silence. Restent :
    // la Résistance (un dé sur une cible que la carte refuse), Éruption ensorcelée (dés qui explosent, sans écriture
    // en texte), Agrandissement et Lévitation (sauvegarde d'une cible non consentante) et Frappe sûre (une liste vide). L'éditeur
    // ne réécrit le bloc que si l'on touche à ses briques : une fiche ouverte puis enregistrée reste intacte.
    expect({ total: entrees.length, differents }).toMatchSnapshot();
  });
});

describe("V4-63 : « Proposer depuis le texte » pour un sort", () => {
  it("garde la charge de la première activation proposée comme effets du sort", () => {
    const activation = {
      activations: [
        {
          id: "souffle",
          label: { fr: "Souffle" },
          cost: { action: "action", resources: [] },
          targets: { kind: "creature" },
          effects: [{ action: "deal_damage", who: "target", amount: { op: "dice", count: 2, faces: 6 }, damage_type: "fire" }],
          variants: [],
        },
      ],
      durable_effects: [],
    };
    const effets = effetsDeSortDepuisProposition([{ blockType: "activation", data: activation }], NOMS);
    expect(effets?.effects[0]).toMatchObject({ action: "deal_damage", damage_type: "fire" });
    expect(zEffectsBlockData.safeParse(effets).success).toBe(true);
  });
  it("rien de saisissable : pas de bloc", () => {
    expect(effetsDeSortDepuisProposition([{ blockType: "resources", data: { resources: [] } }], NOMS)).toBeNull();
  });
});
