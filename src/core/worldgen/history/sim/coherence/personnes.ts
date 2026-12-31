import type { SimEvent } from "../journal";
import type { Mesure, Passage, Verification } from "./banc";

/**
 * V4-268 (spec §33.9) — les personnes en place au banc, sur des mondes où
 * elles décident. Ailleurs, tout est sans objet : personne n'y signe rien.
 */

/** Ce fait est-il de ceux que quelqu'un décide ? Une guerre de la carte et une loi arrachée par un groupe n'en sont pas. */
export function seDecide(e: SimEvent): boolean {
  switch (e.kind) {
    case "war":
      return !e.imposed;
    case "succession":
      return e.outcome === "crisis" || e.outcome === "marriage";
    case "edict":
      return e.outcome === "issued" && e.cause?.kind !== "demande";
    case "violence":
      return e.form !== "sack";
    case "schism":
    case "institution_founded":
      return true;
    case "pact_broken":
      return e.reason === "absent" || e.reason === "perjury";
    default:
      return false;
  }
}

const SANS_OBJET: Mesure = { compte: 0, total: 0 };
const siElles = (mesure: (p: Passage) => Mesure) => (p: Passage) => (p.sim.state.personnes ? mesure(p) : SANS_OBJET);

export const VERIFICATIONS_PERSONNES: readonly Verification[] = [
  {
    cle: "faits_sans_personne",
    libelle: "Guerres, trônes disputés, édits, persécutions, schismes, fondations, trahisons et unions qui ne citent personne",
    max: 0,
    invariant: true,
    mesure: siElles((p) => {
      const decides = p.sim.journal.filter(seDecide);
      const muets = decides.filter((e) => !e.cause?.par);
      return { compte: muets.length, total: Math.max(1, decides.length), ...(muets.length > 0 ? { detail: [...new Set(muets.map((e) => e.kind))].join(", ") } : {}) };
    }),
  },
  {
    cle: "decisions_en_trop",
    libelle: "Personnes qui ont décidé deux fois la même année",
    max: 0,
    invariant: true,
    mesure: siElles((p) => {
      const vues = new Set<string>();
      let deux = 0;
      let total = 0;
      for (const e of p.sim.journal) {
        const par = e.cause?.par;
        // Une trahison et la guerre qu'elle ouvre sont une seule décision ; la paix ne fait que la rappeler.
        if (!par || !seDecide(e) || (e.kind === "pact_broken" && e.reason === "perjury")) continue;
        const cle = `${par.genre}:${par.id}:${par.rang}:${e.year}`;
        total += 1;
        if (vues.has(cle)) deux += 1;
        vues.add(cle);
      }
      return { compte: deux, total: Math.max(1, total) };
    }),
  },
  {
    cle: "guerres_par_rancune",
    libelle: "Guerres qu'une rancune personnelle a fait pencher",
    pourcent: true,
    mesure: siElles((p) => {
      const guerres = p.sim.journal.filter((e) => e.kind === "war" && e.cause?.par);
      return { compte: guerres.filter((e) => e.cause!.par!.raisons.includes("avenge")).length, total: guerres.length };
    }),
  },
];
