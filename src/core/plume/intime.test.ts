import { compterLesMoules } from "./banc";
import { describe, expect, it } from "vitest";
import { cranDeLIntime, joueLesEtapes, MATURE_TONES, parseRecit, RECIT_PERSONNES, REGISTRES_DU_RECIT, type MatureTone } from "../campaigns/recit";
import { AVANCES, ETAPES_DE_LA_NUIT, estUneEtape, GESTES_DE_LA_COUR, type Avance, type MotifDeLAvance } from "../psyche/avances";
import { TOURNURES_DE_L_INTIME } from "@/src/i18n/plume";
import { INTIME_EXPLICITE } from "@/src/i18n/plume/intimeCruFr";
import { fait, rangerLesFaits, ref, relireLesFaits, type FaitADire, type FaitNarrable, type Issue } from "./fait";
import { direLIntime, symbolesDeLIntime, type IntimeADire } from "./intime";
import { nuitDEssai } from "./intimeDEssai";
import { SYMBOLES_DE_L_INTIME } from "./symboles";
import { verifierLesTournures } from "./verifier";

const PJ = ref("pj", "Aube", { estLePersonnage: true });
const MIRA = ref("m", "Mira");
const NON: readonly [Issue, MotifDeLAvance][] = [
  ["partielle", "not_yet"], ["partielle", "not_here"], ["partielle", "slows"], ["partielle", "offers_else"],
  ["echec", "not_attracted"], ["echec", "taken"], ["echec", "solitary"], ["echec", "not_enough"], ["fumble", "hostile"], ["fumble", "insists"],
];
const avance = (cle: Avance, issue: Issue, seuil: MotifDeLAvance = "free", plus: Partial<FaitADire> = {}): FaitADire => ({ sorte: "intime", acteur: PJ, cible: MIRA, moyen: { cle, nom: "" }, issue, seuil, texte: "x", ...plus });
const ranger = (...fs: FaitADire[]) => {
  const types: FaitNarrable[] = [];
  for (const f of fs) fait(types, f);
  return types;
};
const dire = (fs: FaitADire[], cran: MatureTone | null, plus: Partial<IntimeADire> = {}) => direLIntime({ graine: 7, tour: "t", personne: "tu", nom: "Aube", faits: ranger(...fs), cran, dejaDites: [], ...plus });

describe("les tournures de l'intime (V4-388)", () => {
  it("passent le vérificateur, sans chiffre, sans genre ni anatomie supposés", () => {
    expect(verifierLesTournures(TOURNURES_DE_L_INTIME, SYMBOLES_DE_L_INTIME)).toEqual([]);
    for (const t of TOURNURES_DE_L_INTIME.flatMap((l) => l.textes)) expect(t).not.toMatch(/\d|\bsexe\b|\bseins?\b|\bcet? homme\b|\bcette femme\b/);
  });

  it("aucune situation n'a moins de douze phrases (V4-389)", () => {
    expect(compterLesMoules(TOURNURES_DE_L_INTIME).filter((s) => s.moules < s.cible).map((s) => s.cle)).toEqual([]);
  });

  it("chaque geste, chaque issue, chaque ton a sa phrase, aux trois personnes", () => {
    for (const personne of RECIT_PERSONNES) for (const cran of MATURE_TONES) for (const g of AVANCES.filter((x) => x !== "matin")) {
      for (const [issue, motif] of [["reussite", "free"], ...NON] as const) {
        const attendues = symbolesDeLIntime(ranger(avance(g, issue, motif))[0]!, cran).length;
        expect(dire([avance(g, issue, motif)], cran, { personne }), `${personne} ${cran} ${g} ${motif}`).toHaveLength(attendues);
      }
    }
  });

  it("un refus n'est jamais suivi d'une tournure d'acte, à aucun ton", () => {
    for (const cran of MATURE_TONES) for (const registre of REGISTRES_DU_RECIT) for (const g of [...GESTES_DE_LA_COUR, ...ETAPES_DE_LA_NUIT]) for (const [issue, motif] of NON) for (let i = 0; i < 4; i++) {
      const tournures = dire([avance(g, issue, motif, { autre: ref("b", "Bran") })], cran, { registre, tour: `t${i}`, explicite: true }).flatMap((d) => d.tournures);
      expect(tournures.filter((t) => /^(?:etape|oui|a-plusieurs|objet|accord)/.test(t))).toEqual([]);
    }
    for (const g of GESTES_DE_LA_COUR) expect(dire([avance(g, "echec", "free", { acteur: MIRA, cible: PJ, circonstances: ["repond"] })], "raw").flatMap((d) => d.tournures).every((t) => t.startsWith("declin"))).toBe(true);
    // Et une étape ne se dit que d'un geste accordé : toute tournure d'étape en porte la condition par son symbole.
    for (const l of TOURNURES_DE_L_INTIME.filter((x) => x.symbole === "pc_intime_reponse")) expect(l.si?.some((c) => c.startsWith("issue:")), l.lot).toBe(true);
  });

  it("les trois tons donnent trois textes pour la même scène ; réglage éteint, une phrase", () => {
    const scene = [avance("nuit", "reussite"), avance("devetir", "reussite"), avance("actes", "reussite")];
    for (let i = 0; i < 40; i++) for (const registre of REGISTRES_DU_RECIT) {
      const textes = MATURE_TONES.map((cran) => dire(scene, cran, { tour: `t${i}`, registre }).map((d) => d.texte).join(" "));
      expect(new Set(textes).size).toBe(3);
      // Le ton pudique s'arrête au seuil.
      expect(dire(scene, "modest", { tour: `t${i}`, registre }).flatMap((d) => d.tournures).filter((t) => t.startsWith("etape"))).toEqual([]);
    }
    for (const [issue, motif] of [["reussite", "free"], ...NON] as const) {
      const dites = dire([avance("baiser", issue, motif)], null);
      expect(dites).toHaveLength(1);
      expect(dites[0]!.texte).toMatch(/^[^.!?]+\.$/);
    }
  });

  it("une nuit à trois nomme chaque personne, et l'accessoire ne se dit que dans une étape accordée", () => {
    const aTrois = dire([avance("nuit", "reussite", "free", { autre: ref("b", "Bran") })], "romantic").map((d) => d.texte).join(" ");
    expect(aTrois).toMatch(/Bran/);
    expect(dire([avance("caresses", "reussite", "free", { moyen: { cle: "caresses", nom: "une plume" } })], "romantic").map((d) => d.texte).join(" ")).toMatch(/[Uu]ne plume/);
    expect(dire([avance("caresses", "partielle", "slows", { moyen: { cle: "caresses", nom: "une plume" } })], "romantic").map((d) => d.texte).join(" ")).not.toMatch(/plume/);
  });

  it("la même graine redit la même chose, et ce qui a été lu ne revient pas aussitôt", () => {
    const f = [avance("baiser", "reussite")];
    expect(dire(f, "romantic")).toEqual(dire(f, "romantic"));
    const lues = dire(f, "romantic").flatMap((d) => d.tournures);
    expect(dire(f, "romantic", { dejaDites: lues }).flatMap((d) => d.tournures).filter((t) => lues.includes(t))).toEqual([]);
  });

  it("le journal garde la cause et la troisième personne", () => {
    const types = ranger(avance("baiser", "echec", "taken", { autre: ref("b", "Bran"), texte: "Mira refuse." }));
    expect(relireLesFaits(rangerLesFaits(types, ["Mira refuse."]))[0]).toMatchObject({ sorte: "intime", seuil: "taken", issue: "echec", autre: { nom: "Bran" } });
  });

  it("le niveau explicite, quand il existe, porte sa condition, et se replie sur le cru direct", () => {
    for (const l of INTIME_EXPLICITE) expect(l.si, l.lot).toEqual(expect.arrayContaining(["explicite", "cran:raw"]));
    expect(dire([avance("actes", "reussite")], "raw", { explicite: true })).toHaveLength(2);
  });
});

describe("le réglage", () => {
  it("éteint par défaut ; les étapes ne se jouent qu'aux tons qui les racontent", () => {
    const r = parseRecit({});
    expect([cranDeLIntime(r), joueLesEtapes(r), r.intime_explicite]).toEqual([null, false, false]);
    expect(joueLesEtapes({ scenes_intimes: true, ton_intime: "modest" })).toBe(false);
    expect(joueLesEtapes({ scenes_intimes: true, ton_intime: "raw" })).toBe(true);
  });
});

describe("la liaison d'essai", () => {
  it("passe par les vraies règles : un refus d'abord, puis une nuit, étape par étape, et un matin", () => {
    for (const cran of MATURE_TONES) {
      const tours = nuitDEssai(7, cran);
      expect(tours.map((t) => t.action)).toContain("Au matin.");
      expect(tours.every((t) => t.texte)).toBe(true);
      expect(tours.some((t) => t.issue === "partielle" || t.issue === "echec")).toBe(true);
      expect(tours.some((t) => estUneEtape(t.geste))).toBe(cran !== "modest");
    }
    const textes = MATURE_TONES.map((cran) => nuitDEssai(7, cran).map((t) => t.texte).join(" "));
    expect(new Set(textes).size).toBe(3);
  });
});
