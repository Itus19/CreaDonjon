import { DROIT_COMMUN } from "../../../corps";
import type { SimEvent } from "../journal";
import type { Mesure, Passage, Verification } from "./banc";

/**
 * V4-279 (`specs/societes.md` §3) — les pactes et les corps au banc, sur des
 * mondes dont les alliances sont vivantes. Sur un monde au réglage simple,
 * tout est sans objet : il ne signe rien.
 *
 * L'approvisionnement et les accords du jour de la paix (trêve, rachat) se
 * comptent à part : ils sont bien plus nombreux et finissent d'eux-mêmes.
 */

const de = <K extends SimEvent["kind"]>(p: Passage, kind: K) => p.sim.journal.filter((e): e is Extract<SimEvent, { kind: K }> => e.kind === kind);

const vivantes = (p: Passage): boolean => p.sim.state.diplomatie !== undefined;

const SANS_OBJET: Mesure = { compte: 0, total: 0 };

/** Une mesure qui n'a de sens que si les alliances vivent. */
const siVivantes = (mesure: (p: Passage) => Mesure) => (p: Passage) => (vivantes(p) ? mesure(p) : SANS_OBJET);

/** Les pactes d'État à État qui engagent pour des années. */
const DE_PASSAGE: ReadonlySet<string> = new Set(["supply", "ransom", "truce"]);

/** Les fins où quelqu'un a manqué à sa parole. */
const TRAHISONS: ReadonlySet<string> = new Set(["absent", "perjury"]);

const siecles = (p: Passage) => p.annees / 100;

export const VERIFICATIONS_ALLIANCES: readonly Verification[] = [
  {
    cle: "pactes_par_siecle",
    libelle: "Pactes signés par siècle (hors convois, trêves et rachats)",
    min: 1,
    mesure: siVivantes((p) => ({ compte: de(p, "pact_signed").filter((e) => e.joinedId === null && !DE_PASSAGE.has(e.pact)).length, total: siecles(p) })),
  },
  {
    cle: "convois_par_siecle",
    libelle: "Accords d'approvisionnement signés par siècle",
    mesure: siVivantes((p) => ({ compte: de(p, "pact_signed").filter((e) => e.pact === "supply").length, total: siecles(p) })),
  },
  {
    cle: "duree_des_pactes",
    libelle: "Durée moyenne d'un pacte, en années (hors convois, trêves et rachats)",
    mesure: siVivantes((p) => {
      const finis = de(p, "pact_broken").filter((e) => e.ended && !DE_PASSAGE.has(e.pact));
      return { compte: finis.reduce((a, e) => a + e.year - e.since, 0), total: finis.length };
    }),
  },
  {
    cle: "pactes_trahis",
    libelle: "Pactes finis parce que quelqu'un a manqué à sa parole",
    pourcent: true,
    mesure: siVivantes((p) => {
      const finis = de(p, "pact_broken").filter((e) => e.pact !== "supply");
      return { compte: finis.filter((e) => TRAHISONS.has(e.reason)).length, total: finis.length };
    }),
  },
  {
    cle: "alliances_sans_cause",
    libelle: "Pactes et corps nés ou finis sans cause au journal ; genres en faute",
    max: 0,
    pourcent: true,
    invariant: true,
    mesure: siVivantes((p) => {
      const faits = p.sim.journal.filter((e) => e.kind === "pact_signed" || e.kind === "pact_broken" || e.kind === "body_founded" || e.kind === "body_ended");
      const manque = faits.filter((e) => e.cause === undefined);
      return { compte: manque.length, total: faits.length, ...(manque.length > 0 ? { detail: [...new Set(manque.map((e) => e.kind))].join(", ") } : {}) };
    }),
  },
  {
    cle: "corps_par_siecle",
    libelle: "Corps et ligues fondés par siècle",
    mesure: siVivantes((p) => ({ compte: de(p, "body_founded").length, total: siecles(p) })),
  },
  {
    cle: "duree_des_corps",
    libelle: "Durée moyenne d'un corps ou d'une ligue, en années",
    mesure: siVivantes((p) => {
      const finis = de(p, "body_ended");
      return { compte: finis.reduce((a, e) => a + e.year - e.since, 0), total: finis.length };
    }),
  },
  {
    cle: "mondes_a_droit_commun",
    libelle: "Mondes où au moins une assemblée commune (paix, trêve, diète, congrès, arbitrage) s'est tenue",
    pourcent: true,
    mesure: siVivantes((p) => ({ compte: de(p, "body_founded").some((e) => DROIT_COMMUN[e.body] !== undefined) ? 1 : 0, total: 1 })),
  },
];
