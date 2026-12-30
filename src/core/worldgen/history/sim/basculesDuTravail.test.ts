import { describe, expect, it } from "vitest";
import { formeDeSociete } from "../../groupes";
import { CLES_DE_TRACES, CRISES } from "../../reponses";
import { facteurDuPrixDuTravail, regimeDeTravail, SECTEURS, type VilleDuTravail } from "../../travail";
import { grandMonde } from "../grandMondeEssai";
import type { HistoryEvent } from "../simulate";
import { chronicleToTimelineEntries } from "../timeline";
import { simulateHistory } from "../simulate";
import { PAS_DU_TRAVAIL, stepTravail } from "./basculesDuTravail";
import { formeLueDansLHistoire } from "./contestations";
import type { WorldSimState } from "./etat";
import { runSimulation } from "./pas";
import { poser } from "./reponses";
import { classesDeLaVille, PART_DES_ENCLOS } from "./societe";
import { villeDuTravailDeLHistoire } from "./travail";

type Bascule = Extract<HistoryEvent, { kind: "labour_shift" }>;
const base = grandMonde();
const vivant = { ...base, travail: "alive" as const };
// Calculés ici, hors du délai d'un test.
const depart = runSimulation(vivant, { years: 100, instantane: true });
const { monde } = depart;
const paix = new Uint8Array(1_000);
const premierPas = (s: WorldSimState) => s.startYear + PAS_DU_TRAVAIL * Math.ceil((s.presentYear - s.startYear) / PAS_DU_TRAVAIL + 1);

function villeDe(state: WorldSimState, i: number): VilleDuTravail {
  const v = formeLueDansLHistoire(state, monde, i, false);
  return villeDuTravailDeLHistoire(state, monde, i, v, formeDeSociete(v))!;
}

/** Deux pas de la société sur la ville `i`, avec `entre` fait au monde entre les deux ; ce que la ville a dit au second. */
function deuxPas(i: number, entre: (s: WorldSimState, annee: number) => void) {
  const state = structuredClone(depart.instantane!);
  const y = premierPas(state);
  const dits: Bascule[] = [];
  const emit = (e: HistoryEvent) => void (e.kind === "labour_shift" && e.siteId === monde.siteIds[i] && dits.push(e));
  state.year = y;
  stepTravail(state, y, monde, paix, emit);
  const avant = villeDe(state, i);
  entre(state, y + PAS_DU_TRAVAIL);
  state.year = y + PAS_DU_TRAVAIL;
  stepTravail(state, y + PAS_DU_TRAVAIL, monde, paix, emit);
  return { state, avant, apres: villeDe(state, i), dits };
}

const fondees = depart.state.sites.flatMap((s, i) => (s.founded ? [i] : []));

describe("ce qui fait changer le travail dans l'histoire (V4-333)", () => {
  it("au réglage simple, l'histoire est celle d'avant, à l'octet", () => {
    const absente = simulateHistory(base, { years: 150 });
    const simple = simulateHistory({ ...base, travail: "simple" }, { years: 150 });
    expect(JSON.stringify(simple)).toBe(JSON.stringify(absente));
  });

  it("une épidémie qui emporte un quart d'une ville : les bras manquent, le travail renchérit, un lien bascule, avec sa cause", () => {
    const epidemie = (i: number) => (s: WorldSimState) => void (s.population.pop[i]! *= 0.75);
    // Une ville où le manque de bras change un lien de la terre.
    const i = fondees.find((k) => {
      const v = villeDe(depart.instantane!, k);
      if (v.poids.land <= 0) return false;
      const court = { ...v, bras: "short" as const };
      return regimeDeTravail(court, "land").bond !== regimeDeTravail({ ...v, bras: undefined }, "land").bond && SECTEURS.some((s) => v.poids[s] > 0 && facteurDuPrixDuTravail(court, s) > 1);
    });
    expect(i).toBeDefined();
    const { avant, apres, dits } = deuxPas(i!, epidemie(i!));
    expect(avant.bras).not.toBe("short");
    expect(apres.bras).toBe("short");
    // Là où le marché fixe les gages, ils montent.
    const marche = SECTEURS.find((s) => apres.poids[s] > 0 && regimeDeTravail(apres, s).wage_setter === "market")!;
    expect(facteurDuPrixDuTravail(apres, marche)).toBeGreaterThan(facteurDuPrixDuTravail(avant, marche));
    expect(dits).toHaveLength(1);
    expect(dits[0]).toMatchObject({ sector: "land", axis: "bond", to: "wage", reason: "hands_short" });
    // La frise la raconte.
    const entree = chronicleToTimelineEntries({ ...simulateHistory(vivant, { years: 10 }), events: dits }, vivant).find((e) => e.title.startsWith("On travaille autrement à "));
    expect(entree!.summary).toMatch(/Les bras y manquent/);
  });

  it("une loi d'enclosure : le commun d'une petite ville tombe aux maisons, avec sa cause, et la part « à l'écart » grossit", () => {
    const ENCLOSURE = CLES_DE_TRACES.indexOf("enclosure");
    const i = fondees.find((k) => regimeDeTravail(villeDe(depart.instantane!, k), "land").owner === "commons");
    expect(i).toBeDefined();
    const loi = (s: WorldSimState, annee: number) => poser(s, i!, ENCLOSURE, 1, annee, CRISES.indexOf("revolt"), 0);
    const { state, avant, apres, dits } = deuxPas(i!, loi);
    expect(avant.lois?.enclosure).toBeFalsy();
    expect(apres.lois?.enclosure).toBe(true);
    expect(dits[0]).toMatchObject({ sector: "land", axis: "owner", from: "commons", reason: "enclosure" });
    const sans = structuredClone(state);
    sans.reponses!.traces[i!] = sans.reponses!.traces[i!]!.filter((x) => x[0] !== ENCLOSURE);
    const [ecartSans, ecartAvec] = [classesDeLaVille(sans, monde, i!, false)[4]!, classesDeLaVille(state, monde, i!, false)[4]!];
    expect(ecartAvec - ecartSans).toBeCloseTo(PART_DES_ENCLOS, 5);
  });
});
