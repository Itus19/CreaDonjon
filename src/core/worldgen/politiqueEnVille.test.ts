import { describe, expect, it } from "vitest";
import { zSettlementBlockData, type SettlementBlockData } from "../schemas/blocks/settlement";
import { faitsDuTour, lireGesteDeContestation } from "../rules/faitsDuTour";
import { faitVuIci } from "../rules/tamisDuPresent";
import { rumeursDeLHistoire } from "./cityWeeks";
import { fetesDeLAnnee } from "./culture/fetes";
import { REPUBLICAN_CALENDAR } from "../calendar/defaultCalendar";
import { eventPhrase, EVENT_TYPES, eventsOfWeek, facteurDuPresent, villeDEvenements } from "./events";
import { avecLeRegimeEcrit, contestationsDites, direLeRegimeDIci, semaineDeLAssemblee, zPouvoirEcrit, type ContestationPresente } from "./politiqueEnVille";
import { regimeDeDepart, regimeEnRangs, type Regime } from "./regimeAxes";
import type { RegimeValues } from "./regime";

const neutre: RegimeValues = { stability: 0, grip: 0, legitimacy: 0, cohesion: 0, prosperity: 0, crime: 0, corruption: 0 };
const ROI = regimeDeDepart("orders", [], 0);
const ASSEMBLEE: Regime = { ...ROI, lawmaker: "assembly", voice: "adults", popular_vote: "assembly", selection: "lot", term: "fixed" };
const affaire = (degree: number): ContestationPresente => ({ group: "class:workers", name: null, law: "edict:tax:grain", degree, since: 1200 });

function ville(regime?: Regime, contests: ContestationPresente[] = [], seed = 11): SettlementBlockData {
  return zSettlementBlockData.parse({
    __v: 1, seed, population: 10_000, zone: "ville", wealth: "correcte", biome: "temperate_deciduous_forest",
    history_present: { stability: 0.5, famine: null, epidemic: null, war: null, refugees: 0, ...(regime ? { politics: { axes: regimeEnRangs(regime), ...(contests.length > 0 ? { contests } : {}) } } : {}) },
  });
}
const semaines = (v: SettlementBlockData, n = 104) => Array.from({ length: n }, (_, w) => eventsOfWeek(villeDEvenements(v), neutre, w)).flat();
const compte = (v: SettlementBlockData, key: string) => semaines(v).filter((e) => e.key === key).length;

describe("V4-277 — les lois contestées se voient en ville", () => {
  it("sans régime d'histoire, aucun événement ne change", () => {
    for (const t of EVENT_TYPES) if (t.scale === "week" && ["supplique", "refus_de_l_impot"].includes(t.key)) expect(facteurDuPresent(t.key, ville().history_present)).toBe(0);
    expect(facteurDuPresent("greve", ville().history_present)).toBe(1);
    expect(semaines(ville()).some((e) => ["supplique", "refus_de_l_impot", "assemblee"].includes(e.key) || e.why)).toBe(false);
  });

  it("chaque degré visible a ses événements, et ils nomment la loi et le groupe", () => {
    expect(compte(ville(ROI, [affaire(1)]), "supplique")).toBe(0);
    expect(compte(ville(ROI, [affaire(2)]), "supplique")).toBeGreaterThan(5);
    expect(compte(ville(ROI, [affaire(3)]), "refus_de_l_impot")).toBeGreaterThan(5);
    expect(compte(ville(ROI, [affaire(4)]), "greve")).toBeGreaterThan(compte(ville(ROI), "greve") + 5);
    expect(compte(ville(ROI, [affaire(5)]), "emeute")).toBeGreaterThan(compte(ville(ROI), "emeute") + 5);
    const ev = semaines(ville(ROI, [affaire(4)])).find((e) => e.key === "greve" && e.visibility !== "hidden")!;
    expect(eventPhrase(ev)).toMatch(/Les gens qui travaillent contestent l'édit/);
    expect(faitVuIci(ev, "v")!.phrase).toMatch(/contestent/);
  });

  it("on s'assemble une fois l'an, à date fixe, là où l'on vote seulement", () => {
    expect(semaineDeLAssemblee(11, ville(ROI).history_present!.politics)).toBeNull();
    const libre = ville(ASSEMBLEE);
    expect(compte(libre, "assemblee")).toBe(2);
    const fete = fetesDeLAnnee(libre, REPUBLICAN_CALENDAR).find((f) => f.genre === "assembly");
    expect(fete?.jour).not.toBeNull();
    expect(fetesDeLAnnee(ville(ROI), REPUBLICAN_CALENDAR).some((f) => f.genre === "assembly")).toBe(false);
  });

  it("le régime se dit en mots, sans jamais montrer ses axes", () => {
    expect(direLeRegimeDIci(ville(ASSEMBLEE).history_present)).toMatch(/^Démocratie d'assemblée\. L'assemblée de tous y fait la loi/);
    expect(direLeRegimeDIci(ville().history_present)).toBeNull();
  });

  it("un murmure ne se raconte pas ; une affaire publique, si, et de loin à partir du refus de l'impôt", () => {
    expect(contestationsDites(ville(ROI, [affaire(0)]).history_present!.politics)).toEqual([]);
    expect(contestationsDites(ville(ROI, [affaire(2)]).history_present!.politics)).toHaveLength(1);
    const rumeurs = (degre: number) => rumeursDeLHistoire({ sources: [{ cityId: "b", name: "Valmuet", settlement: ville(ROI, [affaire(degre)]), regime: null }], hereId: "a", edges: [{ source_entity_id: "a", target_entity_id: "r" }, { source_entity_id: "b", target_entity_id: "r" }], toWeek: 10 });
    expect(rumeurs(2)).toEqual([]);
    expect(rumeurs(4)[0]!.phrase).toMatch(/cela gronde à Valmuet/);
  });

  it("ce que le MJ écrit l'emporte, axe par axe", () => {
    const ecrit = zPouvoirEcrit.parse({ axes: { voice: "adults" }, laws: [{ law: "charter", posed: true }] });
    expect(avecLeRegimeEcrit(ROI, ecrit.axes)).toEqual({ ...ROI, voice: "adults" });
    expect(zPouvoirEcrit.safeParse({ axes: { voice: "tous" } }).success).toBe(false);
  });
});

describe("V4-277 — le personnage s'en mêle", () => {
  it("lit les gestes à la première personne, et rien d'autre", () => {
    expect(lireGesteDeContestation("Je signe la supplique.")).toEqual({ sens: "aider", force: 0.25 });
    expect(lireGesteDeContestation("Je parle au nom des grévistes devant le conseil.")).toEqual({ sens: "aider", force: 0.5 });
    expect(lireGesteDeContestation("Je vais cacher les meneurs dans ma grange")).toEqual({ sens: "aider", force: 0.5 });
    expect(lireGesteDeContestation("Je rejoins la grève")).toEqual({ sens: "aider", force: 1 });
    expect(lireGesteDeContestation("Je dénonce les meneuses à la garde.")).toEqual({ sens: "briser", force: 1 });
    expect(lireGesteDeContestation("Je brise la grève")).toEqual({ sens: "briser", force: 1 });
    for (const p of ["Est-ce que je signe la supplique ?", "Je ne signe pas la supplique", "Il brise la grève", "Je lui dis « je rejoins la grève »", "Je porte mon sac"]) expect(lireGesteDeContestation(p), p).toBeNull();
  });

  it("le geste devient un fait qui pèse, seulement là où l'on conteste, et jamais quand le jet a échoué", () => {
    const quand = { annee: 1200, saison: 1 };
    const la = (contests: ContestationPresente[]) => ({ siteId: "s1", population: 10_000, politique: ville(ROI, contests).history_present!.politics });
    const { faits, phrases } = faitsDuTour({ quand, ville: la([affaire(2)]), phrase: "Je défends la supplique", detail: {} });
    expect(faits).toEqual([{ id: "contest_helped:1200:s1", genre: "contest_helped", annee: 1200, saison: 1, ville: "s1", source: "personnage", force: 0.5 }]);
    expect(phrases[0]).toMatch(/contestent l'édit/);
    expect(faitsDuTour({ quand, ville: la([]), phrase: "Je défends la supplique", detail: {} }).faits).toEqual([]);
    expect(faitsDuTour({ quand, ville: la([affaire(2)]), phrase: "Je défends la supplique", detail: { check: { verdict: "fail" } } }).faits).toEqual([]);
  });
});
