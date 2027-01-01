import { describe, expect, it } from "vitest";
import { avecLeMelangeSuppose, competencesDeLAtelier, composerDApresLaPhrase, compositionDeDepart, natureDe, pouvoirsDe, regler, type CompetenceDeMagie } from "./atelierDeMagie";
import { composer, effortDuSort, plafondDuSort } from "./composer";
import { MAGIE_D_ESSAI as CATALOGUE } from "./magieEssai";
import { CLES_DE_POUVOIR, pouvoirDe, VERBES } from "./pouvoirsMagiques";

const TOUT = CATALOGUE.flatMap((c) => (c.magic?.kind === "element" ? (c.magic.mixes ?? []).map((m) => m.key) : []));
const atelier = (niveaux: Record<string, number> = {}, essayes: readonly string[] = []) => competencesDeLAtelier(CATALOGUE, niveaux, essayes);
const phrase = (t: string, catalogue: readonly CompetenceDeMagie[] = atelier()) => composerDApresLaPhrase(catalogue, t);

describe("l'atelier de sorts (V5-33)", () => {
  it("n'envoie ni le contrecoup, ni les listes de sorts, ni un mélange jamais essayé", () => {
    expect(TOUT.length).toBeGreaterThan(0);
    const envoye = JSON.stringify(atelier());
    for (const m of TOUT) expect(envoye).not.toContain(`"key":"${m}"`);
    expect(envoye).not.toMatch(/"well"|"spells"|roll_table/);
    expect(JSON.stringify(atelier({}, TOUT))).toContain(`"key":"${TOUT[0]}"`);
  });

  it("deux éléments jamais mêlés se chiffrent sans dire ce qu'ils donnent", () => {
    const deux = CATALOGUE.find((c) => c.magic?.kind === "element" && c.magic.mixes?.length)!;
    const autre = deux.magic?.kind === "element" ? deux.magic.mixes![0]!.with : "";
    const elements = [deux.key, autre];
    expect(natureDe(atelier(), elements)).toBeNull();
    const suppose = avecLeMelangeSuppose(atelier(), elements);
    const c = compositionDeDepart(suppose, "damage", elements)!;
    expect(composer(suppose, c, "Essai").ok).toBe(true);
  });

  it("chaque pouvoir s'ouvre sur des réglages qui se tiennent", () => {
    for (const v of VERBES) {
      for (const p of pouvoirsDe(v)) {
        expect(pouvoirDe(p).manque).toBeUndefined();
        const c = compositionDeDepart(CATALOGUE, p, ["e-tout"]);
        const r = c && composer(CATALOGUE, c, "Essai");
        expect(r && r.ok, p).toBe(true);
      }
    }
    expect(CLES_DE_POUVOIR.filter((p) => pouvoirDe(p).manque).every((p) => !pouvoirsDe(pouvoirDe(p).verbe).includes(p))).toBe(true);
  });

  it("changer un réglage remet les autres d'accord", () => {
    const c = compositionDeDepart(CATALOGUE, "damage", ["e-feu"])!;
    const zone = regler(regler(c, { cible: 4, jet: "attack" }), { zone: { forme: "sphere", taille: 6 } });
    expect(zone).toMatchObject({ cible: 1, jet: "save" });
    expect(regler(zone, { cible: "touch" }).zone).toBeUndefined();
    for (const x of [zone, regler(zone, { cible: "touch" }), regler(c, { portee: "far" })]) expect(composer(CATALOGUE, x, "Essai").ok).toBe(true);
  });

  it("un sort au-dessus du plafond dit de combien, et propose de forcer", () => {
    const c = regler(compositionDeDepart(CATALOGUE, "damage", ["e-feu"])!, { tranches: 7 });
    const r = composer(CATALOGUE, c, "Essai");
    if (!r.ok) throw new Error("refusé");
    expect(effortDuSort(r.sort.cout, plafondDuSort({ propres: { "e-feu": 4, "i-harm": 9 } }, r.sort.competences))).toEqual({ geste: "forcer", de: 3, dd: 17 });
  });

  it("« je veux voir à travers sa cape » propose une composition ; une phrase sans magie, rien", () => {
    expect(phrase("Je veux voir à travers sa cape")).toMatchObject({ pouvoir: "see_through" });
    expect(phrase("lui faire oublier mon nom")).toMatchObject({ pouvoir: "forget" });
    expect(phrase("appeler un brouillard épais")).toMatchObject({ pouvoir: "weather", ciel: "fog" });
    expect(phrase("le paralyser")).toMatchObject({ pouvoir: "hinder", etat: "paralyzed" });
    expect(phrase("le figer hors du temps")).toMatchObject({ pouvoir: "freeze", duree: "minute" });
    expect(phrase("remonter le temps d'un round")).toMatchObject({ pouvoir: "rewind" });
    expect(phrase("le faire vieillir")).toMatchObject({ pouvoir: "age", annees: 10 });
    expect(phrase("transmuter ces planches en fer")).toMatchObject({ pouvoir: "transmute", matiere: { de: "planches", vers: "fer" } });
    expect(phrase("je commande une bière")).toBeNull();
  });

  it("l'élément nommé l'emporte, sinon le mieux connu", () => {
    const feu = CATALOGUE.find((c) => c.key === "e-feu")!.name;
    expect(phrase(`blesser avec ${feu}`, atelier({ "e-tout": 9 }))?.elements).toEqual(["e-feu"]);
    expect(phrase("le blesser", atelier({ "e-tout": 9 }))?.elements).toEqual(["e-tout"]);
  });
});
