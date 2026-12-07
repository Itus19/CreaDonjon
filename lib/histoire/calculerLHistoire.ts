import { menerLeCalcul, resultatDuCalcul, zMessageDuCalcul, type DemandeDeCalcul, type MessageDAvancement, type MessageDuCalcul } from "@/src/core/worldgen/history/calculEnFond";
import type { WorldExport } from "@/src/core/schemas/worldExport";
import type { AzgaarWorldSummary } from "@/src/core/worldgen/azgaar/toWorldExport";

/**
 * V3.2-197 — lance le calcul de l'histoire d'une carte loin de l'écran : dans
 * un Web Worker quand le navigateur en a, sinon dans le fil principal, un
 * siècle à la fois, l'écran repeint entre deux siècles. `surAvancement`
 * reçoit un message par siècle ; `annuler` termine le calcul, et la promesse
 * est alors rejetée par une `CalculAnnule` (rien n'a été écrit).
 *
 * Coût : aucun appel réseau ; l'écriture reste la seule route d'import, après
 * le calcul (docs/QUOTAS.md).
 */

export class CalculAnnule extends Error {
  constructor() {
    super("Calcul de l'histoire annulé");
    this.name = "CalculAnnule";
  }
}

export interface CalculEnCours {
  resultat: Promise<{ data: WorldExport; summary: AzgaarWorldSummary }>;
  annuler: () => void;
}

export function calculerLHistoire(demande: DemandeDeCalcul, surAvancement: (m: MessageDAvancement) => void): CalculEnCours {
  let annule = false;
  let rejeter: (e: Error) => void = () => {};
  let worker: Worker | null = null;
  const resultat = new Promise<{ data: WorldExport; summary: AzgaarWorldSummary }>((resoudre, rejet) => {
    rejeter = rejet;
    const recevoir = (brut: unknown) => {
      if (annule) return;
      const lu = zMessageDuCalcul.safeParse(brut);
      if (!lu.success) {
        rejet(new Error("Message du calcul illisible"));
        worker?.terminate();
        return;
      }
      const m: MessageDuCalcul = lu.data;
      if (m.type === "avancement") surAvancement(m);
      else if (m.type === "erreur") {
        worker?.terminate();
        rejet(new Error(m.message));
      } else {
        worker?.terminate();
        try {
          resoudre(resultatDuCalcul(m));
        } catch (e) {
          rejet(e instanceof Error ? e : new Error(String(e)));
        }
      }
    };
    if (typeof Worker !== "undefined") {
      worker = new Worker(new URL("./histoire.worker.ts", import.meta.url));
      worker.onmessage = (e: MessageEvent<unknown>) => recevoir(e.data);
      worker.onerror = (e) => {
        worker?.terminate();
        rejet(new Error(e.message || "Le calcul de l'histoire a échoué"));
      };
      worker.postMessage(demande);
    } else {
      // Sans worker : le même calcul, une pause entre deux siècles pour que l'écran se repeigne.
      // Il commence au tour suivant : l'écran reçoit d'abord de quoi annuler.
      setTimeout(() => void menerLeCalcul(demande, { envoyer: recevoir, entreDeuxTranches: () => new Promise((r) => setTimeout(r, 0)), annule: () => annule }), 0);
    }
  });
  return {
    resultat,
    annuler: () => {
      if (annule) return;
      annule = true;
      worker?.terminate();
      rejeter(new CalculAnnule());
    },
  };
}
