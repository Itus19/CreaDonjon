import { describe, expect, it } from "vitest";
import { DEFAULT_RECIT, type CranConte } from "../campaigns/recit";
import { consigneConteuse, contexteConteuse, nettoyerRecit } from "./conteuse";
import { CRANS_DU_RECIT, jetonsEstimes } from "./cransDuRecit";
import { soloNarrationToolSchema } from "./soloNarrationProposal";
import type { TurnContextInput, TurnContextNpc } from "./turnContext";

const CRANS: CranConte[] = ["petit", "moyen", "grand"];

const bram: TurnContextNpc = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Bram",
  attitudeLabel: "cordial",
  zone: "near",
  description: "Aubergiste de l'Ancre Rouillée depuis vingt ans, large d'épaules, il connaît chaque marin du port et leurs dettes.",
  temperament: "tempérament : Dureté forte",
  noticed: "l'air soucieux",
};

/** Un tour type : une auberge, trois présents, un jet, des récits passés. */
function tour(partial: Partial<TurnContextInput> = {}): TurnContextInput {
  return {
    locationName: "L'Ancre Rouillée",
    player: { name: "Perrin", description: "Un petit homme sec aux mains tachées d'encre.", state: "PV 9/12", standing: "on le salue", concealedMarks: ["SIGNE-CACHE"] },
    addressedNpcId: bram.id,
    addressedIsQuestion: true,
    time: { day: 3, hour: 22, minute: 15 },
    lighting: "dim",
    npcs: [bram, { id: "esquisse-1", name: "L'elfe taciturne", attitudeLabel: null, zone: "far", note: "essuie des chopes" }],
    quests: [{ title: "Le collier des Ventdescartes", openObjectives: ["Entrer dans l'entrepôt"], steps: [{ token: "E1", text: "Entrer dans l'entrepôt" }] }],
    offerableQuests: [{ id: "q-1", title: "QUETE-A-CONFIER", giverName: "Bram", objectives: [] }],
    facts: ["Perrin — Persuasion : 14 contre DD 12 — réussite"],
    changes: ["Il est 22h20."],
    hints: ["Une ouverture."],
    playerAction: "« Bram, tu as vu passer le capitaine ? »",
    recentNarrations: ["RECIT-1. ".repeat(20), "RECIT-2. ".repeat(20), "RECIT-3.", "RECIT-4.", "RECIT-5."],
    locationDescription: "Une salle basse et enfumée, des tables de bois sombre.",
    weather: "Le personnage est à l'intérieur. Dehors : pluie.",
    recentPlayerActions: ["je pousse la porte"],
    moveTargets: [{ id: "lieu-2", name: "Le port" }],
    rooms: [{ name: "Cuisine", description: "" }],
    currentRoom: { name: "Grande salle", description: "Un âtre et six tables." },
    plan: { reperes: ["âtre"], sorties: ["la rue", "la cuisine"], places: [] },
    secrets: [{ name: "Bram", text: "SECRET-DU-MJ" }],
    priceList: ["Bière : 4 pc"],
    purse: "1 po",
    wikiPassages: ["PASSAGE-DU-WIKI"],
    absents: [{ id: "abs-1", label: "ABSENT" }],
    ...partial,
  };
}

describe("consigneConteuse", () => {
  it("dit la longueur du cran, la personne et le registre de la partie", () => {
    for (const cran of CRANS) {
      const { min, max } = CRANS_DU_RECIT[cran].mots;
      expect(consigneConteuse(DEFAULT_RECIT, cran)).toContain(`De ${min} à ${max} mots`);
      expect(consigneConteuse(DEFAULT_RECIT, cran)).toContain(DEFAULT_RECIT.registre);
    }
    expect(consigneConteuse({ ...DEFAULT_RECIT, personne: "vous" }, "petit")).toContain("Vous poussez la porte");
  });

  it("tient son budget à chaque cran, hors registre", () => {
    for (const cran of CRANS) expect(jetonsEstimes(consigneConteuse({ ...DEFAULT_RECIT, registre: "" }, cran))).toBeLessThanOrEqual(CRANS_DU_RECIT[cran].budgetConsigne);
  });

  it("un contenu mature allumé entre avec sa limite, coupé il n'est pas mentionné", () => {
    expect(consigneConteuse({ ...DEFAULT_RECIT, scenes_intimes: true }, "petit")).toContain("que des personnages adultes");
    expect(consigneConteuse(DEFAULT_RECIT, "petit")).not.toContain("SCÈNES INTIMES");
  });
});

describe("contexteConteuse", () => {
  it("un tour type tient son budget à chaque cran", () => {
    for (const cran of CRANS) expect(jetonsEstimes(contexteConteuse(tour(), cran))).toBeLessThanOrEqual(CRANS_DU_RECIT[cran].budgetContexte);
  });

  it("les faits, les changements et l'action entrent à tous les crans, à l'identique", () => {
    for (const cran of CRANS) {
      const texte = contexteConteuse(tour(), cran);
      for (const attendu of ["Persuasion : 14 contre DD 12", "Il est 22h20.", "tu as vu passer le capitaine", "Bram", "PV 9/12"]) expect(texte).toContain(attendu);
    }
  });

  it("chaque cran ajoute de la matière", () => {
    const [petit, moyen, grand] = CRANS.map((c) => contexteConteuse(tour(), c)) as [string, string, string];
    for (const absent of ["enfumée", "l'air soucieux", "RECIT-1", "PASSAGE-DU-WIKI", "Le collier"]) expect(petit).not.toContain(absent);
    for (const present of ["enfumée", "l'air soucieux", "RECIT-1", "la cuisine"]) expect(moyen).toContain(present);
    for (const absent of ["RECIT-2", "PASSAGE-DU-WIKI", "Le collier"]) expect(moyen).not.toContain(absent);
    for (const present of ["RECIT-1", "RECIT-4", "PASSAGE-DU-WIKI", "Le collier"]) expect(grand).toContain(present);
  });

  it("aucun champ de l'ancien récit, aucun identifiant, aucun repère", () => {
    const champs = Object.keys((soloNarrationToolSchema(["a"], ["b"], {}) as { properties: Record<string, unknown> }).properties).filter((c) => c !== "narration");
    expect(champs.length).toBeGreaterThan(5);
    for (const cran of CRANS) {
      const tout = `${consigneConteuse({ ...DEFAULT_RECIT, scenes_intimes: true, violence_crue: true, themes_durs: true }, cran)}\n${contexteConteuse(tour({ road: "vers le port" }), cran)}`;
      for (const champ of [...champs, "world_note", bram.id, "esquisse-1", "lieu-2", "[E1]", "secrets-du-mj"]) expect(tout).not.toMatch(new RegExp(`(?<![\\w-])${champ.replace(/[[\]]/g, "\\$&")}(?![\\w-])`));
    }
  });

  it("ni secret du MJ, ni signe dissimulé, ni quête à confier, ni absent, à aucun cran", () => {
    for (const cran of CRANS) for (const cache of ["SECRET-DU-MJ", "SIGNE-CACHE", "QUETE-A-CONFIER", "ABSENT"]) expect(contexteConteuse(tour(), cran)).not.toContain(cache);
  });

  it("V4-81 : dehors, un, deux ou trois détails de nature selon le cran, encadrés, avec leur consigne ; sinon rien", () => {
    const nature = ["Une plante que le personnage ne sait pas nommer : longues lanières brunes et lisses, accrochées aux rochers à marée basse.", "Des traces de lièvre en plusieurs endroits.", "Quelques traces de renard."];
    CRANS.forEach((cran, i) => {
      const [avec, sans] = [contexteConteuse(tour({ nature }), cran), contexteConteuse(tour(), cran)];
      expect(nature.map((n) => avec.includes(n))).toEqual([true, i > 0, i > 1]);
      expect(avec).toContain("Ne nomme aucune autre plante");
      expect(avec.indexOf("<donnee")).toBeLessThan(avec.indexOf(nature[0]!));
      expect(sans).not.toContain("nature-alentour");
      expect(sans).not.toContain("Ne nomme aucune autre plante");
      // Ce que ces lignes pèsent : moins d'un sixième du budget au petit cran.
      expect(jetonsEstimes(avec) - jetonsEstimes(sans)).toBeLessThanOrEqual([150, 175, 190][i]!);
    });
  });

  it("les prix n'entrent que si on les demande", () => {
    expect(contexteConteuse(tour(), "grand")).not.toContain("Bière");
    expect(contexteConteuse(tour({ playerAction: "je demande le prix d'une bière" }), "petit")).toContain("Bière : 4 pc");
    expect(contexteConteuse(tour({ playerAction: "c'est combien ?", priceList: [] }), "petit")).toContain("personne ne cite de prix");
  });

  it("ce qui vient du monde reste encadré, les faits et l'action non (règle 10)", () => {
    const texte = contexteConteuse(tour(), "grand");
    const dansUneBalise = (morceau: string) => {
      const avant = texte.slice(0, texte.indexOf(morceau));
      return (avant.match(/<donnee /g) ?? []).length > (avant.match(/<\/donnee>/g) ?? []).length;
    };
    for (const monde of ["L'Ancre Rouillée", "enfumée", "Aubergiste", "RECIT-1", "PASSAGE-DU-WIKI", "Le collier", "Une ouverture", "PV 9/12"]) expect(dansUneBalise(monde), monde).toBe(true);
    for (const jeu of ["Persuasion : 14", "Il est 22h20", "tu as vu passer"]) expect(dansUneBalise(jeu), jeu).toBe(false);
  });

  it("deux tours de suite dans la même scène partagent le début du contexte", () => {
    const suite = tour({ facts: ["Autre fait"], playerAction: "je m'assieds", addressedNpcId: null, time: { day: 3, hour: 22, minute: 40 }, player: { ...tour().player!, state: "PV 3/12" } });
    const [a, b] = [contexteConteuse(tour(), "petit"), contexteConteuse(suite, "petit")];
    const personnes = a.indexOf("</donnee>", a.indexOf("personnes-presentes"));
    expect(personnes).toBeGreaterThan(0);
    expect(b.slice(0, personnes)).toBe(a.slice(0, personnes));
  });

  it("une foule est coupée : celui à qui l'on parle d'abord, puis les plus proches", () => {
    const foule: TurnContextNpc[] = Array.from({ length: 20 }, (_, i) => ({ id: `n${i}`, name: `Quidam-${i}.`, attitudeLabel: null, zone: i === 10 ? "engaged" : "far" }));
    const texte = contexteConteuse(tour({ npcs: foule, addressedNpcId: "n19" }), "petit");
    expect(texte.match(/^- Quidam-/gm)).toHaveLength(CRANS_DU_RECIT.petit.presents);
    expect(texte).toContain("- Quidam-19.");
    expect(texte).toContain("- Quidam-10.");
    expect(texte).toContain("d'autres personnes");
  });

  it("budget débordé : le confort sort d'abord, les faits jamais", () => {
    const long = tour({ recentNarrations: Array.from({ length: 5 }, (_, i) => `RECIT-${i + 1} ${"mot ".repeat(900)}`), facts: Array.from({ length: 30 }, (_, i) => `Fait ${i} du combat`) });
    const texte = contexteConteuse(long, "grand");
    expect(jetonsEstimes(texte)).toBeLessThanOrEqual(CRANS_DU_RECIT.grand.budgetContexte);
    expect(texte).toContain("RECIT-1 ");
    expect(texte).not.toContain("RECIT-4 ");
    for (let i = 0; i < 30; i++) expect(texte).toContain(`Fait ${i} du combat`);
  });

  it("personne dans la pièce, aucun fait : c'est dit", () => {
    const texte = contexteConteuse(tour({ npcs: [], addressedNpcId: null, facts: [], changes: [] }), "petit");
    expect(texte).toContain("Personne d'autre n'est avec le personnage");
    expect(texte).toContain("rien d'autre que l'action");
  });
});

describe("nettoyerRecit", () => {
  it("rend le récit tel quel, sans ses emballages", () => {
    expect(nettoyerRecit("  Bram hoche la tête.  ")).toBe("Bram hoche la tête.");
    expect(nettoyerRecit("<think>je réfléchis</think>\nBram sourit.")).toBe("Bram sourit.");
    expect(nettoyerRecit("```text\nBram sourit.\n```")).toBe("Bram sourit.");
    expect(nettoyerRecit("**Récit :**\n\nBram sourit.")).toBe("Bram sourit.");
    expect(nettoyerRecit("Récit de guerre aux lèvres, Bram sourit.")).toBe("Récit de guerre aux lèvres, Bram sourit.");
  });

  it("une phrase coupée net par le garde-fou est retirée", () => {
    expect(nettoyerRecit("Bram sourit. Il pose la cho")).toBe("Bram sourit.");
    expect(nettoyerRecit("Bram sourit")).toBe("Bram sourit");
  });

  it("rien d'utilisable : null", () => {
    expect(nettoyerRecit("  ")).toBeNull();
    expect(nettoyerRecit("<think>sans fin")).toBeNull();
  });
});
