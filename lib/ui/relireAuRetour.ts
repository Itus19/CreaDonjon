/** Ce dont la relecture a besoin du document : testable sans navigateur. */
export type DocumentVisible = Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">;

/**
 * V3.2-245 — rappelle `lire` une fois chaque fois que l'onglet redevient
 * visible, et jamais autrement (docs/QUOTAS.md Q2). Le solo ne sonde plus :
 * rien n'y change sans un geste de la personne qui joue, et chaque geste
 * relit déjà ce qu'il touche. Revenir sur l'onglet couvre le seul cas restant,
 * un geste fait ailleurs (un autre onglet, un autre appareil). Ne fait pas la
 * première lecture : l'appelant la fait. Rend la fonction qui arrête l'écoute
 * (à appeler au démontage).
 */
export function relireAuRetour(lire: () => void, doc: DocumentVisible = document): () => void {
  const auChangement = () => {
    if (doc.visibilityState === "visible") lire();
  };
  doc.addEventListener("visibilitychange", auChangement);
  return () => doc.removeEventListener("visibilitychange", auChangement);
}
