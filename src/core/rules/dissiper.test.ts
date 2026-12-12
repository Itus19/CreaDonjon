import { describe, expect, it } from "vitest";
import { choixNommeDansLaPhrase, dissiper, faitsDeDissipation, type EffetEnCours } from "./dissiper";

/**
 * V4-112 (brique C20) — mettre fin à un effet qui dure, sur les sorts du SRD
 * 5.2.1 : Dissipation de la magie (tout sort du 3e niveau ou moins prend fin ;
 * au-delà, un test d'incantation contre 10 + le niveau ; un emplacement plus
 * haut relève le seuil), Délivrance des malédictions (toutes les
 * malédictions), Restauration suprême (UN effet : Charmé ou Pétrifié, une
 * malédiction), Restauration partielle (UN état parmi quatre).
 */

/** Un dé du serveur, aux valeurs données dans l'ordre (règle 8 : jamais ici). */
const des = (...valeurs: number[]) => {
  let i = 0;
  return { nextInt: (max: number) => Math.min(max - 1, (valeurs[i++] ?? 1) - 1) };
};

const effet = (e: Partial<EffetEnCours> & { instanceId: string }): EffetEnCours => ({ label: e.instanceId, spellLevel: null, tags: [], conditions: [], ...e });

describe("Dissipation de la magie", () => {
  const cible = [
    effet({ instanceId: "immobilisation", label: "Immobilisation de personne", spellLevel: 2, conditions: ["paralyzed"] }),
    effet({ instanceId: "lenteur", label: "Lenteur", spellLevel: 3 }),
    effet({ instanceId: "metamorphose", label: "Métamorphose", spellLevel: 4 }),
    effet({ instanceId: "rage", label: "Rage" }),
  ];

  it("met fin à tout sort de niveau 3 ou moins, et fait tenter un test au-delà (réussi)", () => {
    // d20 = 12, +3 (incantation) = 15 contre DD 14 : la Métamorphose tombe aussi.
    const r = dissiper({ spells: { max_level: 3, check_bonus: 3 }, which: "all" }, cible, [], des(12));
    expect(r.ended.map((e) => [e.instanceId, e.how])).toEqual([
      ["immobilisation", "level"],
      ["lenteur", "level"],
      ["metamorphose", "check"],
    ]);
    expect(r.ended[2].check).toEqual({ roll: 12, total: 15, dc: 14 });
    expect(r.resisted).toEqual([]);
  });

  it("le test raté laisse le sort ; une aptitude (la Rage) n'est pas un sort", () => {
    const r = dissiper({ spells: { max_level: 3, check_bonus: 3 }, which: "all" }, cible, [], des(5));
    expect(r.ended.map((e) => e.instanceId)).toEqual(["immobilisation", "lenteur"]);
    expect(r.resisted).toEqual([{ instanceId: "metamorphose", label: "Métamorphose", check: { roll: 5, total: 8, dc: 14 } }]);
  });

  it("lancé au 4e niveau : la Métamorphose tombe sans test", () => {
    const r = dissiper({ spells: { max_level: 4, check_bonus: 3 }, which: "all" }, cible, [], des());
    expect(r.ended.map((e) => [e.instanceId, e.how])).toContainEqual(["metamorphose", "level"]);
    expect(r.resisted).toEqual([]);
  });
});

describe("Délivrance des malédictions", () => {
  it("toutes les malédictions prennent fin, rien d'autre", () => {
    const r = dissiper(
      { tags: ["curse"], which: "all" },
      [effet({ instanceId: "c1", spellLevel: 3, tags: ["curse"] }), effet({ instanceId: "c2", tags: ["curse"] }), effet({ instanceId: "benediction", spellLevel: 1 })],
      [],
      des(),
    );
    expect(r.ended.map((e) => [e.instanceId, e.how])).toEqual([
      ["c1", "tag"],
      ["c2", "tag"],
    ]);
  });
});

describe("Restauration suprême — un seul effet", () => {
  const spec = { conditions: ["charmed", "petrified"], tags: ["curse"], which: "one" as const };

  it("Charmé par un sort : l'effet qui l'impose prend fin, et lui seul", () => {
    const r = dissiper(spec, [effet({ instanceId: "charme", spellLevel: 1, conditions: ["charmed"] }), effet({ instanceId: "c1", tags: ["curse"] })], ["charmed"], des());
    expect(r.ended.map((e) => [e.instanceId, e.how])).toEqual([["charme", "condition"]]);
    expect(r.conditionsRemoved).toEqual(["charmed"]);
  });

  it("ce que la phrase nomme passe d'abord (la malédiction plutôt que l'état)", () => {
    const r = dissiper(spec, [effet({ instanceId: "charme", conditions: ["charmed"] }), effet({ instanceId: "c1", tags: ["curse"] })], ["charmed"], des(), "curse");
    expect(r.ended.map((e) => e.instanceId)).toEqual(["c1"]);
    expect(r.conditionsRemoved).toEqual([]);
  });

  it("Pétrifié sans effet qui le tienne (posé à la main) : l'état seul est retiré", () => {
    const r = dissiper(spec, [], ["petrified", "prone"], des());
    expect(r.ended).toEqual([]);
    expect(r.conditionsRemoved).toEqual(["petrified"]);
  });
});

describe("Restauration partielle", () => {
  it("un état parmi Assourdi, Aveuglé, Empoisonné et Paralysé", () => {
    const r = dissiper({ conditions: ["blinded", "deafened", "paralyzed", "poisoned"], which: "one" }, [], ["poisoned", "blinded"], des(), "poisoned");
    expect(r.conditionsRemoved).toEqual(["poisoned"]);
  });

  it("rien à lever : rien ne change", () => {
    const r = dissiper({ conditions: ["blinded"], which: "one" }, [effet({ instanceId: "x", spellLevel: 2 })], ["prone"], des());
    expect(r).toEqual({ ended: [], resisted: [], conditionsRemoved: [] });
  });
});

describe("choixNommeDansLaPhrase et faitsDeDissipation", () => {
  const spec = { conditions: ["charmed", "petrified"], tags: ["curse"] };
  it("la phrase nomme la malédiction, ou rien", () => {
    expect(choixNommeDansLaPhrase("je lève la malédiction de Bran", spec)).toBe("curse");
    expect(choixNommeDansLaPhrase("je touche Bran", spec)).toBeUndefined();
    expect(choixNommeDansLaPhrase("il n'est plus empoisonné", spec)).toBeUndefined();
  });
  it("ce qui prend fin, ce qui résiste, ou rien", () => {
    const nom = (k: string) => ({ petrified: "Pétrifié" })[k] ?? k;
    expect(faitsDeDissipation("Dissipation de la magie", "Bran", { ended: [{ instanceId: "a", label: "Lenteur", how: "level" }], resisted: [{ instanceId: "b", label: "Métamorphose", check: { roll: 5, total: 8, dc: 14 } }], conditionsRemoved: [] }, nom)).toEqual([
      "Dissipation de la magie : Lenteur prend fin sur Bran.",
      "Métamorphose résiste (test d'incantation : 8 contre DD 14).",
    ]);
    expect(faitsDeDissipation("Restauration suprême", "Bran", { ended: [], resisted: [], conditionsRemoved: ["petrified"] }, nom)).toEqual(["Restauration suprême : Bran n'est plus Pétrifié."]);
    expect(faitsDeDissipation("Délivrance des malédictions", "Bran", { ended: [], resisted: [], conditionsRemoved: [] }, nom)).toEqual(["Délivrance des malédictions : rien à lever sur Bran."]);
  });
});
