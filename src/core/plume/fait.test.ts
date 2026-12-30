import { describe, expect, it } from "vitest";
import { factSansIssue } from "../rules/rollFactDisplay";
import { conditionsVraies } from "./conditions";
import { fait, genreDeLaFiche, margeDe, phraseParDefaut, rangerLesFaits, ref, relireLesFaits, situationDuFait, type FaitADire, type FaitNarrable } from "./fait";
import { PHRASES_DES_FAITS } from "@/src/i18n/plume/faits";

const edran = ref("pj", "Edran", { genre: "m", estLePersonnage: true });
const mabelle = ref("pnj", "Mabelle", { reprises: ["l'aubergiste"] });
const discretion = { cle: "stealth", nom: "Dextérité (Discrétion)" };

/** Chaque sorte, avec la phrase que les services écrivaient en dur avant V4-303. */
const DORES: [FaitADire, string][] = [
  [{ sorte: "action_libre", acteur: edran, texte: "je m'assois près du feu" }, "Edran : je m'assois près du feu"],
  [{ sorte: "jet", acteur: edran, moyen: discretion, mesures: { total: 17, de: 14, dd: 13 }, chiffres: "Dextérité +3", issue: "reussite" }, "Edran — Dextérité (Discrétion) : 17 (dé : 14, Dextérité +3) contre DD 13 — réussite."],
  [{ sorte: "jet", acteur: edran, cible: mabelle, moyen: { cle: "insight", nom: "Sagesse (Intuition)" }, mesures: { total: 9, de: 9, dd: 15 }, seuil: "porte solide 13, pluie +2", issue: "echec" }, "Edran — Sagesse (Intuition) sur Mabelle : 9 (dé : 9) contre DD 15 (porte solide 13, pluie +2) — échec."],
  [{ sorte: "jet", acteur: edran, moyen: { cle: "initiative", nom: "Initiative" }, mesures: { total: 12, de: 10 } }, "Edran — Initiative : 12 (dé : 10)."],
  [{ sorte: "reussite_evidente", acteur: edran }, "Réussite sans jet : action évidente pour Edran."],
  [{ sorte: "reussite_automatique", moyen: { cle: "", nom: "Force (Athlétisme)" }, mesures: { dd: 10 } }, "Force (Athlétisme) : réussite automatique contre DD 10."],
  [{ sorte: "echec_automatique", moyen: { cle: "", nom: "Sagesse (Perception)" }, texte: "Assourdi" }, "Sagesse (Perception) : échec automatique, Assourdi."],
  // Changée à dessein : « au choix du joueur » était au masculin.
  [{ sorte: "sans_jet", acteur: edran }, "Joué sans jet, au choix de la personne qui joue."],
  [{ sorte: "tentative", acteur: mabelle, moyen: { cle: "pister", nom: "pister" }, mesures: { dd: 15 }, circonstances: ["plein_soleil"], issue: "echec" }, "Issue décidée par le moteur : Mabelle tente de pister (DD 15, en plein soleil, avec désavantage) — échec."],
  // Changée à dessein : « ce qu'il ou elle en retient ».
  [{ sorte: "tentative_secrete", acteur: mabelle, cible: edran, moyen: { cle: "reperer", nom: "repérer" } }, "Issue décidée par le moteur : Mabelle tente de repérer Edran ; ce que cela lui apprend reste secret."],
  [{ sorte: "piste_effacee", acteur: mabelle, moyen: { cle: "pass-without-trace", nom: "Passage sans trace" }, issue: "echec" }, "Issue décidée par le moteur : Mabelle tente de pister, mais Passage sans trace ne laisse aucune trace à suivre — échec."],
  [{ sorte: "desamorcage", acteur: edran, cible: ref("hidden-pit", "fosse cachée"), moyen: { cle: "caler", nom: "caler la trappe" }, issue: "reussite" }, "Edran neutralise fosse cachée : caler la trappe."],
  [{ sorte: "desamorcage", acteur: edran, cible: ref("needle", "aiguille"), moyen: { cle: "test", nom: "désarmer l'aiguille" }, mesures: { total: 16, dd: 15 }, issue: "reussite" }, "Edran réussit à désarmer l'aiguille (16 contre DD 15)."],
  [{ sorte: "desamorcage", acteur: edran, moyen: { cle: "test", nom: "désarmer l'aiguille" }, mesures: { total: 9, dd: 15 }, issue: "echec", circonstances: ["piege_declenche"] }, "Edran échoue à désarmer l'aiguille (9 contre DD 15) et déclenche le piège."],
  [{ sorte: "desamorcage_vain", acteur: edran, texte: "Edran n'a pas ce qu'il faut pour caler la trappe" }, "Edran n'a pas ce qu'il faut pour caler la trappe."],
  [{ sorte: "rien_a_desamorcer", acteur: edran }, "Edran ne trouve rien à neutraliser ici : ne dis pas s'il y avait un piège."],
  [{ sorte: "degagement", acteur: edran, cible: ref("net", "filet"), moyen: { cle: "athletics", nom: "Force (Athlétisme)" }, mesures: { total: 8, dd: 10 }, issue: "echec" }, "Edran se débat dans le filet sans s'en dégager (Force (Athlétisme) 8 contre DD 10)."],
  [{ sorte: "degagement", acteur: edran, cible: ref("net", "filet"), moyen: { cle: "athletics", nom: "Force (Athlétisme)" }, mesures: { total: 12, dd: 10 }, issue: "reussite" }, "Edran se dégage du filet (Force (Athlétisme) 12 contre DD 10)."],
];
const faits = (): { types: FaitNarrable[]; phrases: string[] } => {
  const types: FaitNarrable[] = [];
  return { types, phrases: DORES.map(([f]) => fait(types, f)) };
};

describe("la phrase par défaut (V4-303)", () => {
  it.each(DORES)("redonne la phrase d'avant au caractère près (%#)", (f, phrase) => expect(phraseParDefaut(f)).toBe(phrase));

  it("chaque sorte a sa phrase dorée", () => expect(new Set(DORES.map(([f]) => f.sorte))).toEqual(new Set(Object.keys(PHRASES_DES_FAITS))));

  it("aucun chiffre du fait ne manque à la phrase", () => {
    for (const [f, phrase] of DORES) {
      const lus = phrase.match(/\d+/g) ?? [];
      const voulus = [...Object.values(f.mesures ?? {}).map(String), ...`${f.chiffres ?? ""} ${f.seuil ?? ""}`.split(/\D+/).filter(Boolean)];
      for (const n of voulus) expect(lus, `${f.sorte} : ${phrase}`).toContain(n);
    }
  });

  it("l'écran sait toujours en retirer le seuil et l'issue", () => {
    expect(factSansIssue(DORES[2]![1])).toBe("Edran — Sagesse (Intuition) sur Mabelle : 9 (dé : 9).");
  });
});

describe("les crans que lisent les tournures", () => {
  const marge = (total: number, dd: number) => situationDuFait({ mesures: { total, dd } }).marge;
  it("range la marge d'un jet, des deux côtés du seuil", () => {
    expect([[14, 15], [13, 15], [12, 15], [10, 15], [9, 15]].map(([t, d]) => marge(t!, d!))).toEqual(["de_peu", "de_peu", "net", "net", "de_loin"]);
    expect([[15, 15], [17, 15], [18, 15], [22, 15], [23, 15]].map(([t, d]) => marge(t!, d!))).toEqual(["de_justesse", "de_justesse", "net", "net", "haut_la_main"]);
    expect(margeDe({ mesures: { total: 12 } })).toBeNull();
  });
  it("range la part des points de vie, et lève les conditions", () => {
    expect([0.05, 0.1, 0.25, 0.5].map((part_pv) => situationDuFait({ mesures: { part_pv } }).part_pv)).toEqual(["egratignure", "leger", "serieux", "terrible"]);
    expect(conditionsVraies(situationDuFait({ issue: "echec", mesures: { total: 8, dd: 15 } }))).toEqual(new Set(["issue:echec", "marge:de_loin"]));
  });
  it("lit le genre de la fiche, sans deviner un genre saisi librement", () => {
    expect(["feminine", "masculine", "neutral", "unspecified", { custom: "agenre" }, undefined].map(genreDeLaFiche)).toEqual(["f", "m", "n", "inconnu", "inconnu", "inconnu"]);
  });
});

describe("au journal", () => {
  it("se relit à l'identique, avec le rang de sa phrase", () => {
    const { types, phrases } = faits();
    const range = rangerLesFaits(types, ["Une phrase d'ailleurs.", ...phrases]);
    const relus = relireLesFaits(JSON.parse(JSON.stringify(range)));
    expect(relus.map(({ phrase, ...f }) => (expect(phrase).toBe(Number(f.id) + 1), f))).toEqual(types);
    expect(relus.map((f) => phraseParDefaut(f))).toEqual(phrases);
  });

  it("deux phrases identiques gardent chacune son rang ; une phrase prise dans une autre se retrouve ; un fait sans sa phrase appartient à un autre événement", () => {
    const types: FaitNarrable[] = [];
    const p = fait(types, { sorte: "sans_jet" });
    fait(types, { sorte: "sans_jet" });
    expect(relireLesFaits(rangerLesFaits(types, [p, p])).map((f) => f.phrase)).toEqual([0, 1]);
    expect(relireLesFaits(rangerLesFaits(types, ["Avant.", `Le soir tombe. ${p}`])).map((f) => f.phrase)).toEqual([1, 1]);
    expect(rangerLesFaits(types, ["Avant."])).toBeNull();
  });

  it("un événement d'avant, une forme abîmée ou une sorte inconnue ne cassent rien", () => {
    expect(rangerLesFaits([], ["Une phrase."])).toBeNull();
    for (const brut of [undefined, null, "x", {}, { v: 2, r: [], f: [] }]) expect(relireLesFaits(brut)).toEqual([]);
    expect(relireLesFaits({ v: 1, r: [], f: [{ s: "sorte_de_demain" }, { s: "sans_jet", o: ["inconnue"], a: 9, n: { zz: 4 } }] })).toEqual([{ id: "1", sorte: "sans_jet", phrase: null }]);
  });

  it("tient le plafond : l'événement d'un jet pèse moins de deux fois son poids d'avant", () => {
    const octets = (o: unknown) => new TextEncoder().encode(JSON.stringify(o)).length;
    const mesurer = (f: FaitADire) => {
      const types: FaitNarrable[] = [];
      const facts = [fait(types, f)];
      const check = { what: f.moyen?.nom, expression: "1d20 + 3", total: 17, dc: 13, verdict: "success", trace: [{ text: "volet de dés", value: 14 }, { text: "Dextérité", value: 3 }] };
      const avant = { __v: 1, intent: { text: "je me glisse derrière le comptoir", kind: "skill_check", action_id: "stealth", target_id: null, target_label: null, corrected: false }, facts, ...(f.sorte === "jet" ? { check } : { resolution: "aucune" }) };
      return octets({ ...avant, types: rangerLesFaits(types, facts) }) / octets(avant);
    };
    for (const [f] of DORES) expect(mesurer({ ...f, ...(f.acteur ? { acteur: { ...f.acteur, id: "8d6b1f0e-3c1a-4a52-9f0c-1f2e3d4c5b6a" } } : {}) }), f.sorte).toBeLessThan(2);
  });
});
