import { describe, expect, it } from "vitest";
import { contenuDuRuleset, DOMAINES, profilDe, refusDeSource, REGLES_DES_DOMAINES, sourcesAGarder, sourcesDeLaPartie, sourcesParDefaut, zSourcesChoisies } from "./profil";

/** V4-416 (`specs/debut-de-partie.md` §2 à §4) — ce qu'un jeu de règles apporte, son profil, et la source de chaque domaine. */

const TOUT = ["class", "species", "spell", "item", "weapon"] as const;
const srd = contenuDuRuleset(TOUT, { heriteDuSrd: true });
const sansClasses = contenuDuRuleset(["species", "item"], { heriteDuSrd: false });

describe("le profil d'un jeu de règles", () => {
  it("se déduit de son origine et de ses classes", () => {
    expect(profilDe(srd, { officiel: true })).toBe("srd");
    expect(profilDe(srd, { officiel: false })).toBe("dnd_personnel");
    expect(profilDe(sansClasses, { officiel: false })).toBe("sans_classes");
  });
  it("une base officielle reste elle-même, quoi qu'elle contienne", () => {
    expect(profilDe(contenuDuRuleset([], { heriteDuSrd: true }), { officiel: true })).toBe("srd");
  });
});

describe("la source d'un domaine", () => {
  it("« les règles » est refusé quand le jeu de règles n'a rien à lire", () => {
    const vide = contenuDuRuleset(["species"], { heriteDuSrd: false });
    for (const d of ["langues", "objets", "prix", "magie"] as const) expect(refusDeSource(vide, d, "regles"), d).toBe("absent_des_regles");
    for (const d of ["langues", "objets", "prix", "magie"] as const) expect(refusDeSource(srd, d, "regles"), d).toBeNull();
    expect(refusDeSource(contenuDuRuleset(["language"], { heriteDuSrd: false }), "langues", "regles")).toBeNull();
  });
  it("une source que le domaine ne connaît pas, ou que rien ne joue encore, est refusée aussi", () => {
    expect(refusDeSource(srd, "progression", "monde")).toBe("hors_du_domaine");
    expect(refusDeSource(srd, "fois", "regles")).toBe("hors_du_domaine");
    expect(refusDeSource(srd, "fois", "monde")).toBe("absent_des_regles");
    expect(refusDeSource(srd, "longevite", "monde")).toBeNull();
    // Une seule source possible n'est jamais refusée : il n'y aurait plus rien à choisir.
    expect(refusDeSource(contenuDuRuleset([], { heriteDuSrd: false }), "especes", "regles")).toBeNull();
  });
  it("V5-32 : la magie du monde demande des compétences, et pas de classes", () => {
    const aCompetences = contenuDuRuleset(["species", "item", "skill"], { heriteDuSrd: true });
    expect(refusDeSource(aCompetences, "magie", "monde")).toBeNull();
    expect(sourcesParDefaut("sans_classes", aCompetences).magie).toBe("monde");
    expect(refusDeSource(contenuDuRuleset(["class", "skill"], { heriteDuSrd: true }), "magie", "monde")).toBe("absent_des_regles");
    expect(refusDeSource(sansClasses, "magie", "monde")).toBe("absent_des_regles");
  });
  it("les défauts du profil : D&D suit ses règles, un jeu sans classes confie au monde ce qui se joue déjà", () => {
    expect(sourcesParDefaut("srd", srd)).toEqual({ progression: "regles", especes: "regles", longevite: "regles", langues: "regles", objets: "regles", prix: "regles", magie: "regles", fois: "sans" });
    expect(sourcesParDefaut("dnd_personnel", srd)).toEqual(sourcesParDefaut("srd", srd));
    expect(sourcesParDefaut("sans_classes", sansClasses)).toMatchObject({ longevite: "monde", langues: "monde", prix: "monde", objets: "monde", magie: "regles", fois: "sans" });
  });
  it("un défaut que le jeu de règles ne peut pas tenir retombe sur une source permise", () => {
    const d = sourcesParDefaut("dnd_personnel", contenuDuRuleset(["class"], { heriteDuSrd: false }));
    expect([d.langues, d.prix]).toEqual(["monde", "monde"]);
    for (const x of DOMAINES) expect(REGLES_DES_DOMAINES[x].sources).toContain(d[x]);
  });
});

describe("les sources d'une partie", () => {
  it("une partie d'avant suit ses réglages, et les règles pour le reste", () => {
    expect(sourcesDeLaPartie(null, {})).toEqual({ progression: "regles", especes: "regles", longevite: "regles", langues: "sans", objets: "regles", prix: "regles", magie: "regles", fois: "sans" });
    expect(sourcesDeLaPartie(null, { langues: "peoples", services: "alive" })).toMatchObject({ langues: "monde", prix: "monde" });
    expect(sourcesDeLaPartie(null, { langues: "rules" }).langues).toBe("regles");
  });
  it("ce qui a été choisi à la création tient ; un domaine qui a son réglage suit son réglage, même changé depuis", () => {
    expect(sourcesDeLaPartie({ longevite: "monde", langues: "regles" }, { langues: "peoples" })).toMatchObject({ longevite: "monde", langues: "monde" });
  });
  it("une demande ne peut nommer ni un domaine inconnu, ni une source étrangère au domaine", () => {
    expect(zSourcesChoisies.safeParse({ longevite: "monde" }).success).toBe(true);
    expect(zSourcesChoisies.safeParse({ progression: "monde" }).success).toBe(false);
    expect(zSourcesChoisies.safeParse({ meteo: "regles" }).success).toBe(false);
  });
});

describe("ce que la partie garde", () => {
  it("rien pour des règles D&D sans choix : elle se lit comme avant", () => {
    expect(sourcesAGarder("srd", srd, {})).toEqual({ gardees: null });
    expect(sourcesAGarder("dnd_personnel", srd, { langues: "monde", prix: "regles" })).toEqual({ gardees: null });
  });
  it("l'écart choisi, et celui d'un jeu sans classes ; relu, il redonne les sources voulues", () => {
    expect(sourcesAGarder("srd", srd, { longevite: "monde", objets: undefined })).toEqual({ gardees: { longevite: "monde" } });
    const lu = sourcesAGarder("sans_classes", sansClasses, {});
    if ("refus" in lu) throw new Error(lu.refus);
    expect(sourcesDeLaPartie(lu.gardees, { langues: "peoples", services: "alive", butin: "assembled" })).toEqual(sourcesParDefaut("sans_classes", sansClasses));
    expect(sourcesAGarder("sans_classes", sansClasses, { longevite: "regles" })).toEqual({ gardees: null });
  });
  it("un choix impossible est refusé, en disant lequel", () => {
    expect(sourcesAGarder("srd", srd, { magie: "monde" })).toEqual({ refus: "absent_des_regles", domaine: "magie" });
    expect(sourcesAGarder("sans_classes", contenuDuRuleset(["species"], { heriteDuSrd: false }), { langues: "regles" })).toEqual({ refus: "absent_des_regles", domaine: "langues" });
  });
});
