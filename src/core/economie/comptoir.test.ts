import { describe, expect, it } from "vitest";
import { advanceSceneTime, emptyScene, type SceneState } from "../rules/scene";
import { priceCp } from "../rules/priceList";
import { MONDE_ESSAI } from "../worldgen/history/mondeEssai";
import { simulateHistory } from "../worldgen/history/simulate";
import { INTERDIT, LIBRE } from "../worldgen/vice";
import { comptoirOuvert, coursDuComptoir, lotsAVendre, reventeIci, vendSousLeManteau } from "./comptoir";
import { commerceDuMonde } from "./prix";

/** V4-217 — vendre et acheter sous le manteau. Tous les États du monde d'essai interdisent les drogues. */
const resume = simulateHistory(MONDE_ESSAI, { years: 300 }).summary!;
const lois = (loi: number) => ({ states: resume.present!.states.map(([id]): [string, [number, number, number, number]] => [id, [loi, 0, 0, 0]]), towns: [] });
const interdit = commerceDuMonde(MONDE_ESSAI, { ...resume, present: { ...resume.present!, vice: lois(INTERDIT) } });
const libre = commerceDuMonde(MONDE_ESSAI, { ...resume, present: { ...resume.present!, vice: lois(LIBRE) } });
const site = MONDE_ESSAI.sites.find((s) => interdit.nommee(s.id, "opium")?.politique === "ban")!;

function scene(placeType: string, lieu = "lieu", users = 0.3): SceneState {
  const settlement = { ...site.settlement, siteId: site.id, history_present: { stability: 0.8, famine: null, epidemic: null, refugees: 0, war: null, vice: { users, weight: 0.1, laws: [INTERDIT, 0, 0, 0] } } };
  const vide = { ...emptyScene(lieu, { day: 20, hour: 20, minute: 0 }), life: { locationId: lieu, placeType, settlement, workers: [], agenda: [], regime: null, computed: [], news: [] } };
  return advanceSceneTime(vide as unknown as SceneState, 60);
}
const mots = (cle: string) => ({ label: cle, termes: [] });
const lots = (p: { commerce: typeof interdit; ouvert: boolean; manteau: boolean }) => lotsAVendre({ scene: scene("smoking_den"), siteId: site.id, mots, raison: () => null, ...p }).map((l) => l.lot!.cle);

describe("V4-217 — sous le manteau", () => {
  it("une fumerie vend, une taverne seulement si quelqu'un y revend ; ni l'une ni l'autre n'est un marché", () => {
    expect(vendSousLeManteau(scene("smoking_den"))).toBe(true);
    const tavernes = Array.from({ length: 20 }, (_, i) => vendSousLeManteau(scene("tavern", `t-${i}`)));
    expect(tavernes).toContain(true);
    expect(tavernes).toContain(false);
    expect(Array.from({ length: 20 }, (_, i) => vendSousLeManteau(scene("tavern", `t-${i}`, 0)))).not.toContain(true);
    expect(vendSousLeManteau({ ...scene("smoking_den"), activeCombatId: "x" })).toBe(false);
  });

  it("sous un interdit, l'opium ne s'achète qu'auprès de qui en revend, et rien d'autre ne s'y achète", () => {
    expect(lots({ commerce: interdit, ouvert: true, manteau: false })).not.toContain("opium");
    const ombre = lots({ commerce: interdit, ouvert: false, manteau: true });
    expect(ombre).toContain("opium");
    expect(ombre).not.toContain("laine");
    // Là où la loi le permet, le marché le vend déjà : il n'y paraît qu'une fois.
    expect(lots({ commerce: libre, ouvert: true, manteau: true }).filter((c) => c === "opium")).toHaveLength(1);
    expect(comptoirOuvert(scene("smoking_den"))).toBe(false);
  });

  it("on y revend son opium au prix du marché noir, jamais au grand jour, et racheter ne rapporte rien", () => {
    const vente = { scene: scene("smoking_den"), commerce: interdit, siteId: site.id };
    const objet = { ruleKey: null, prixCp: null, lot: "opium" };
    expect(reventeIci({ ...vente, objet, ouvert: true }).resaleCp).toBeNull();
    const noir = reventeIci({ ...vente, objet, ouvert: false, manteau: true }).resaleCp!;
    expect(noir).toBeGreaterThan(reventeIci({ ...vente, commerce: libre, objet, ouvert: true }).resaleCp!);
    const achat = coursDuComptoir({ commerce: interdit, siteId: site.id, ouvert: false, manteau: true }).find((c) => c.denree.cle === "opium")!;
    expect(noir).toBeLessThan(priceCp(achat.prix));
    expect(reventeIci({ ...vente, objet: { ...objet, lot: "laine" }, ouvert: false, manteau: true }).resaleCp).toBeNull();
    // Une plante cueillie de la famille des drogues suit la même règle.
    const cueillie = { ruleKey: null, prixCp: 100, lot: null, famille: "drugs" as const };
    expect(reventeIci({ ...vente, objet: cueillie, ouvert: false, manteau: true }).resaleCp).toBeGreaterThan(0);
  });
});
