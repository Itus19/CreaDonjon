import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { jeuDuTexte } from "@/src/core/rules/actionDeCreature";
import { zCreatureActionPlay } from "@/src/core/schemas/rule-blocks/creatureBlocks";
import {
  avecSens,
  basculerMot,
  modificateur,
  nomDeCompetence,
  brouillonVersEffetsDAction,
  effetsDActionVersBrouillon,
  idDEntree,
  maitriseDuFp,
  sensEnMetres,
  typeEcrit,
  typeEtSousType,
} from "@/lib/ui/creatureEditeur";

describe("le type d'une créature", () => {
  it("se lit en type et sous-type, et se réécrit pareil", () => {
    expect(typeEtSousType("Dragon (Chromatic)")).toEqual({ type: "Dragon", sousType: "Chromatic" });
    expect(typeEtSousType("dragon")).toEqual({ type: "Dragon", sousType: "" });
    expect(typeEtSousType("Swarm of Tiny Beast")).toEqual({ type: "Swarm of Tiny Beast", sousType: "" });
    expect(typeEcrit("Fiend", "Devil")).toBe("Fiend (Devil)");
    expect(typeEcrit("Beast", " ")).toBe("Beast");
  });
});

describe("maitriseDuFp", () => {
  it("suit la table du livre", () => {
    expect([0, 0.125, 1, 4, 5, 8, 9, 12, 13, 17, 21, 25, 29, 30].map(maitriseDuFp)).toEqual([2, 2, 2, 2, 3, 3, 4, 4, 5, 6, 7, 8, 9, 9]);
  });
});

describe("les sens", () => {
  it("se lisent en mètres et se réécrivent en mètres, le reste gardé", () => {
    const avant = { darkvision: "120 ft.", blindsight: "60 ft.", passive_perception: "21" };
    expect(sensEnMetres(avant)).toEqual({ metres: { darkvision: 36, blindsight: 18 }, passive: 21 });
    const apres = avecSens(avant, "darkvision", 18);
    expect(apres).toEqual({ darkvision: "18 m", blindsight: "60 ft.", passive_perception: "21" });
    expect(sensEnMetres(apres).metres.darkvision).toBe(18);
    expect(avecSens({ darkvision: "18 m" }, "darkvision", undefined)).toBeUndefined();
  });
});

describe("idDEntree", () => {
  it("tire l'identifiant du nom, libre dans le bloc", () => {
    expect(idDEntree("Coup de queue", ["coup-de-queue"])).toBe("coup-de-queue-2");
    expect(idDEntree("", [])).toBe("action");
  });
});

/**
 * Ce que fait chaque action des créatures du SRD 2024, telle que l'import la
 * lit, fait l'aller-retour dans les briques sans rien perdre : une fiche de
 * créature rouverte puis enregistrée sans toucher à ses actions les garde.
 */
type Monstre = { index: string; actions?: { name: string; desc: string }[]; legendary_actions?: { name: string; desc: string }[]; reactions?: { name: string; desc: string }[] };
const MONSTRES = (JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/srd-2024.json"), "utf-8")) as { Monsters: Monstre[] }).Monsters;
const actions = MONSTRES.flatMap((m) =>
  (m.actions ?? []).map((a) => {
    const play = jeuDuTexte({ name: a.name, text: a.desc }, (m.actions ?? []).map((x) => ({ name: x.name })), "action");
    return [`${m.index} : ${a.name}`, play] as const;
  }),
).filter(([, p]) => p.effects !== undefined);

/** Une liste vide et une liste absente disent la même chose (`on_pass: []`). */
function sansListesVides(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sansListesVides);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).filter(([, x]) => !(Array.isArray(x) && x.length === 0)).map(([k, x]) => [k, sansListesVides(x)]));
  return v;
}

describe("les actions des créatures du SRD font l'aller-retour dans les briques", () => {
  it("il y en a", () => expect(actions.length).toBeGreaterThan(300));
  it.each(actions)("%s", (_nom, play) => {
    const { brouillon, activation } = effetsDActionVersBrouillon(play);
    const r = brouillonVersEffetsDAction(brouillon, activation, {});
    if (!r.ok) throw new Error(r.erreurs.join(" ; "));
    const relu = zCreatureActionPlay.parse({ ...play, targets: r.targets, effects: r.effects });
    const attendu = zCreatureActionPlay.parse(play);
    expect(sansListesVides(relu.effects)).toEqual(sansListesVides(attendu.effects));
    expect(relu.targets ?? { kind: "creature" }).toEqual(attendu.targets ?? { kind: "creature" });
  });
});

describe("petits calculs", () => {
  it("nomDeCompetence, modificateur, basculerMot", () => {
    expect(nomDeCompetence("sleight_of_hand")).toBe("Sleight of Hand");
    expect(nomDeCompetence("perception")).toBe("Perception");
    expect([1, 9, 10, 11, 30].map(modificateur)).toEqual([-5, -1, 0, 0, 10]);
    expect(basculerMot(["Fire"], "fire")).toBeUndefined();
    expect(basculerMot(undefined, "cold")).toEqual(["cold"]);
  });
});
