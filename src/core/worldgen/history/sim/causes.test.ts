import { describe, expect, it } from "vitest";
import { chaineDesCauses, idOf, indexDuJournal, relierLesCauses, type CartePourLesCauses, type SimEvent } from "./journal";
import { runSimulation } from "./pas";
import { MONDE_ESSAI } from "../mondeEssai";

/** Un petit monde : deux régions, trois villes, un État par ville. */
const carte: CartePourLesCauses = {
  regionDe: (id) => (id === "v-c" ? "r-2" : "r-1"),
  etatDe: (id) => (id === "v-a" ? "s-a" : id === "v-b" ? "s-b" : null),
  villesDe: (r) => (r === "r-1" ? ["v-a", "v-b"] : ["v-c"]),
  tenait: (etat, ville) => (ville === "v-a" && etat === "s-a") || (ville === "v-b" && etat === "s-b"),
};

const secheresse: SimEvent = { kind: "drought", year: 100, endYear: 103, regionId: "r-1", siteIds: ["v-a", "v-b"], importance: 3 };
const guerre: SimEvent = { kind: "war", year: 98, endYear: 104, attackers: ["s-b"], defenders: ["s-a"], name: null, imposed: false, importance: 6, cause: { kind: "rapport_de_force", because: [] } };
const famine: SimEvent = { kind: "famine", year: 102, endYear: 105, regionId: "r-1", siteIds: ["v-a"], severity: 0.6, importance: 4, cause: { kind: "secheresse", part: 0.7, because: [idOf(secheresse), idOf(guerre)] } };
const ruine: SimEvent = { kind: "ruin", year: 104, siteId: "v-a", stateId: "s-a", reason: "famine", foundedYear: 10, importance: 4 };

describe("la chaîne des causes (V4-223)", () => {
  it("remonte une ruine jusqu'à sa cause et à la cause de sa cause", () => {
    const journal = [secheresse, guerre, ruine, famine];
    relierLesCauses(journal, carte);
    const chaine = chaineDesCauses(indexDuJournal(journal), idOf(ruine));
    expect(chaine.map((m) => [m.kind, m.profondeur])).toEqual([
      ["ruin", 0],
      ["famine", 1],
      ["drought", 2],
      ["war", 2],
    ]);
    expect(chaine[1]).toEqual({ id: idOf(famine), kind: "famine", year: 102, profondeur: 1 });
  });

  it("s'arrête à la profondeur demandée, et sans erreur sur un identifiant absent", () => {
    const journal = [secheresse, guerre, ruine, famine];
    relierLesCauses(journal, carte);
    const index = indexDuJournal(journal);
    expect(chaineDesCauses(index, idOf(ruine), 1).map((m) => m.kind)).toEqual(["ruin", "famine"]);
    // La sécheresse tombée au tamis : la branche s'arrête, la guerre reste.
    index.delete(idOf(secheresse));
    expect(chaineDesCauses(index, idOf(ruine)).map((m) => m.kind)).toEqual(["ruin", "famine", "war"]);
    expect(chaineDesCauses(index, "ruin:0:inconnue")).toEqual([]);
  });

  it("relie les ruines et les exodes au fléau noté par le moteur, et les vidages de la convergence au plan", () => {
    const exode: SimEvent = { kind: "exodus", year: 103, regionId: "r-1", reason: "guerre", people: 2_000, toSiteIds: ["v-c"], importance: 3 };
    const videe: SimEvent = { kind: "ruin", year: 300, siteId: "v-c", stateId: null, reason: "exode", foundedYear: 50, importance: 2 };
    const sansFleau: SimEvent = { kind: "ruin", year: 310, siteId: "v-b", stateId: "s-b", reason: "declin", foundedYear: 50, importance: 2 };
    const journal = [guerre, exode, videe, sansFleau];
    relierLesCauses(journal, carte);
    expect(journal[1].cause).toEqual({ kind: "guerre", because: [idOf(guerre)] });
    expect(journal[2].cause).toEqual({ kind: "limite", because: [] });
    expect(journal[3].cause).toEqual({ kind: "declin", because: [] });
  });

  it("dans une vraie histoire, chaque ruine, chaque exode et chaque paix a une cause, et toute cause nomme un événement du journal", () => {
    const { journal } = runSimulation(MONDE_ESSAI, { years: 600 });
    const index = indexDuJournal(journal);
    for (const e of journal) {
      if (e.kind === "ruin" || e.kind === "exodus" || e.kind === "war_end") expect(e.cause).toBeDefined();
      if (e.cause && "because" in e.cause) for (const id of e.cause.because) expect(index.has(id)).toBe(true);
    }
    const paix = journal.find((e) => e.kind === "war_end");
    expect(paix && chaineDesCauses(index, idOf(paix)).map((m) => m.kind).slice(0, 2)).toEqual(["war_end", "war"]);
  });
});

describe("la cause des faits politiques (V4-231)", () => {
  const paix: SimEvent = { kind: "war_end", year: 104, warYear: 98, attackers: ["s-b"], defenders: ["s-a"], winner: "attackers", siteIds: [], tribute: true, vassal: true, importance: 5, cause: { kind: "guerre", because: [idOf(guerre)] } };
  const chute = (cause: SimEvent["cause"], year = 120): SimEvent => ({ kind: "state_fall", year, stateId: "s-a", reason: "effondrement", importance: 6, cause });
  const relie = (...journal: SimEvent[]) => {
    relierLesCauses(journal, carte);
    return journal;
  };
  const vacille = (facteur: Extract<SimEvent["cause"], { kind: "instabilite" }>["facteur"]): SimEvent["cause"] => ({ kind: "instabilite", facteur, depuis: 110, because: [] });

  it("remonte la chute d'un État vaincu à sa défaite, puis à la guerre", () => {
    const journal = relie(guerre, paix, chute(vacille("defaite")));
    expect(chaineDesCauses(indexDuJournal(journal), idOf(journal[2])).map((m) => m.kind)).toEqual(["state_fall", "war_end", "war"]);
    expect(journal[2].cause).toMatchObject({ facteur: "defaite", depuis: 110 });
  });

  it("n'explique jamais une chute par la paix qu'elle entraîne, ni par la victoire de l'État", () => {
    expect(relie(guerre, chute(vacille("defaite"), 104), paix)[1].cause).toMatchObject({ because: [] });
    const gagnee: SimEvent = { ...paix, winner: "defenders" };
    expect(relie(guerre, gagnee, chute(vacille("defaite")))[2].cause).toMatchObject({ because: [] });
  });

  it("relie la famine d'une ville tenue par l'État, même écrite plus tard, et la crise ou le tribut derrière une dette", () => {
    expect(relie(chute(vacille("famine")), famine)[0].cause).toMatchObject({ because: [idOf(famine)] });
    const ailleurs: SimEvent = { ...famine, siteIds: ["v-b"] };
    expect(relie(chute(vacille("famine")), ailleurs)[0].cause).toMatchObject({ because: [] });
    const crise: SimEvent = { kind: "economic_era", year: 106, endYear: 118, stateId: "s-a", tone: "crise", importance: 3, cause: { kind: "commerce", because: [] } };
    expect(relie(guerre, paix, crise, chute(vacille("dette")))[3].cause).toMatchObject({ because: [idOf(crise)] });
    expect(relie(guerre, paix, chute(vacille("dette")))[2].cause).toMatchObject({ because: [idOf(paix)] });
  });

  it("relie une annexion à la paix qui a fait le vassal", () => {
    const annexion = (suzerainId: string) => chute({ kind: "annexion", suzerainId, depuis: 104, because: [] }, 160);
    expect(relie(guerre, paix, annexion("s-b"))[2].cause).toMatchObject({ because: [idOf(paix)] });
    expect(relie(guerre, paix, annexion("s-c"))[2].cause).toMatchObject({ because: [] });
  });

  it("dans de vraies histoires, tout fait politique a sa cause, et une chute remonte à la cause de sa cause", () => {
    const politiques = new Set<SimEvent["kind"]>(["state_birth", "state_fall", "uprising", "capital_moved", "state_religion", "schism", "town_taken"]);
    let chutes = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { journal } = runSimulation({ ...MONDE_ESSAI, seed }, { years: 2_000 });
      const index = indexDuJournal(journal);
      for (const e of journal) {
        if (!politiques.has(e.kind)) continue;
        const cause = e.cause;
        expect(cause, idOf(e)).toBeDefined();
        const because = cause !== undefined && "because" in cause ? cause.because : [];
        for (const id of because) expect(index.has(id), id).toBe(true);
        if (e.kind === "town_taken") expect(because.map((id) => index.get(id)?.kind)).toEqual(["war"]);
        // Le règlement final et le plan du présent n'ont rien au-dessus d'eux.
        if (e.kind !== "state_fall" || cause?.kind === "reglement" || cause?.kind === "limite") continue;
        chutes += 1;
        expect(because.length, idOf(e)).toBeGreaterThan(0);
        expect(index.get(because[0])?.cause, because[0]).toBeDefined();
      }
    }
    expect(chutes).toBeGreaterThan(0);
  });
});
