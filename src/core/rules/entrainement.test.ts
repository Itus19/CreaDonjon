import { describe, expect, it } from "vitest";
import type { CatalogueDeCompetences } from "./competences";
import { avantLEcheance, competenceDite, langueRequise, niveauDeLaVille, niveauLisible, paroleDEntrainement, sEntrainer } from "./entrainement";
import { heuresPour } from "./pratique";
import { emptyScene } from "./scene";

const JEU: CatalogueDeCompetences = [
  { key: "t-fond", name: "Vigueur", family: "fond", core: "vigor", book_max: 3 },
  { key: "t-arc", name: "Arcs", family: "armes", weapons: ["longbow"], book_max: 3, trains: "vigor" },
  { key: "t-masse", name: "Masses et marteaux", family: "armes", weapons: ["mace"], book_max: 3 },
  { key: "t-lame", name: "Lames longues", family: "armes", weapons: ["longsword"], book_max: 3 },
  { key: "t-forge", name: "Forge", family: "metiers" },
  { key: "t-temps", name: "Temps", family: "magie" },
  { key: "t-feu", name: "Feu", family: "magie" },
];
const base = { catalogue: JEU, pratique: undefined, key: "t-forge", depuis: 10 };
const maitre = (level: number) => ({ kind: "teacher", level }) as const;

describe("les journées d'entraînement", () => {
  it("trente jours auprès d'une maîtresse de niveau 9 créditent 480 heures", () => {
    const e = sEntrainer({ ...base, source: maitre(9), jours: 30 });
    expect(e).toMatchObject({ jours: 30, heures: 480, avant: 0, apres: 7, epuise: false });
  });
  it("et jamais au-delà de son niveau", () => {
    const e = sEntrainer({ ...base, pratique: { hours: { "t-forge": heuresPour(9) - 100 } }, source: maitre(9), jours: 30 });
    expect(e.pratique.hours["t-forge"]).toBe(heuresPour(9));
    expect(e).toMatchObject({ jours: 7, heures: 100, apres: 9, epuise: true });
    expect(sEntrainer({ ...base, pratique: e.pratique, source: maitre(9), jours: 30, depuis: 40 })).toMatchObject({ jours: 0, heures: 0, epuise: true });
  });
  it("un livre donne une fois et demie, et s'arrête au troisième niveau pour une arme", () => {
    expect(sEntrainer({ ...base, source: { kind: "book", level: 9 }, jours: 10 }).heures).toBe(120);
    expect(sEntrainer({ ...base, key: "t-arc", source: { kind: "book", level: 9 }, jours: 30 })).toMatchObject({ apres: 3, epuise: true });
  });
  it("une journée déjà remplie par des jets passe sans rien ajouter, et la suivante compte", () => {
    const e = sEntrainer({ ...base, pratique: { hours: {}, day: { key: "scene:10", hours: 8 } }, source: { kind: "alone" }, jours: 2 });
    expect(e).toMatchObject({ jours: 2, heures: 4, epuise: false });
  });
  it("une séance de deux heures n'en compte que deux", () => {
    expect(sEntrainer({ ...base, source: { kind: "alone" }, jours: 1, heures: 2 }).heures).toBe(1);
  });
});

describe("les livres et les villes", () => {
  it("un traité demande sa langue au niveau 6, un livre au niveau 4", () => {
    expect([1, 6, 7, 12].map(langueRequise)).toEqual([4, 4, 6, 6]);
    expect([3, 5, 6].map((n) => niveauLisible(9, n))).toEqual([null, 6, 9]);
  });
  it("une grande ville enseigne plus loin qu'un village", () => {
    expect([40, 100, 1_000, 10_000, 1_000_000].map(niveauDeLaVille)).toEqual([0, 2, 4, 6, 9]);
  });
});

describe("la phrase", () => {
  it("dit combien de journées, et avec quoi", () => {
    expect(paroleDEntrainement("Je m'entraîne à l'arc pendant dix jours.")).toEqual({ jours: 10, comment: "seul" });
    expect(paroleDEntrainement("J'étudie la forge dans un livre pendant deux semaines")).toEqual({ jours: 14, comment: "livre" });
    expect(paroleDEntrainement("Je prends des leçons de forge avec un maître pendant un mois")).toEqual({ jours: 30, comment: "maitre" });
    expect(paroleDEntrainement("Je m'exerce à la masse")).toEqual({ jours: null, comment: "seul" });
  });
  it("demander qu'on enseigne se dit sans compter les journées", () => {
    expect(paroleDEntrainement("Je demande à un maître de m'enseigner la forge")).toEqual({ jours: null, comment: "maitre", demande: true });
    expect(paroleDEntrainement("Je demande à la doyenne de m'apprendre Lumière pendant trois jours")).toEqual({ jours: 3, comment: "maitre", demande: true });
  });
  it("une phrase ordinaire n'en parle pas", () => {
    for (const t of ["J'étudie la serrure", "Je travaille la foule", "J'apprends la nouvelle", "J'attends trois jours", "Je lis le livre"]) expect(paroleDEntrainement(t), t).toBeNull();
  });
  it("nomme la compétence, au singulier ou au pluriel, ou l'arme du sac", () => {
    const dite = (t: string) => competenceDite(t, JEU, [{ nom: "épée", key: "t-lame" }]);
    expect(dite("Je m'entraîne à l'arc près du feu pendant dix jours")).toBe("t-arc");
    expect(dite("Je m'entraîne aux lames longues")).toBe("t-lame");
    expect(dite("Je m'entraîne à l'épée")).toBe("t-lame");
    expect(dite("Je m'exerce au marteau")).toBe("t-masse");
    expect(dite("Je m'entraîne pendant longtemps")).toBeNull();
  });
});

describe("ce qui l'attend", () => {
  const scene = { ...emptyScene("l"), time: { day: 100, hour: 8, minute: 0 } };
  it("la veille de l'échéance la plus proche arrête l'entraînement", () => {
    expect(avantLEcheance(scene, "pj")).toBeNull();
    const devoirs = { pj: { jour: 100, habite: null, guerres: [], impot: { cityId: "v", montantCp: 100, jours: 0, faits: 0, limite: 112 }, appel: { cityId: "v", limite: 106 } } };
    expect(avantLEcheance({ ...scene, devoirs }, "pj")).toEqual({ jours: 5, quoi: "call" });
    expect(avantLEcheance({ ...scene, devoirs, time: { ...scene.time, day: 130 } }, "pj")).toBeNull();
  });
});
