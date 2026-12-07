/**
 * V3.2-197 — le Web Worker du calcul de l'histoire d'une carte importée : il
 * reçoit une demande (`zDemandeDeCalcul`), mène le calcul du noyau et renvoie
 * un message par siècle, puis le monde importable (`calculEnFond.ts`). Fermer
 * l'écran ou relancer termine le worker (`terminate`) : rien n'est écrit.
 */
import { menerLeCalcul, type MessageDuCalcul } from "@/src/core/worldgen/history/calculEnFond";

const fil = self as unknown as { onmessage: ((e: MessageEvent<unknown>) => void) | null; postMessage: (m: MessageDuCalcul) => void };

fil.onmessage = (e) => {
  void menerLeCalcul(e.data, { envoyer: (m) => fil.postMessage(m), entreDeuxTranches: async () => {} });
};
