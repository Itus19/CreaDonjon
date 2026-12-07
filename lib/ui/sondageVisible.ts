/** Ce dont le sondage a besoin du document : testable sans navigateur. */
export type DocumentVisible = Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">;

/**
 * Rappelle `lire` toutes les `ms` millisecondes, mais seulement tant que
 * l'onglet est visible (docs/QUOTAS.md Q2). Onglet caché : le minuteur
 * s'arrête. Retour sur l'onglet : une relecture tout de suite, puis le
 * rythme reprend. Ne fait pas la première lecture : l'appelant la fait.
 * Rend la fonction qui arrête tout (à appeler au démontage).
 */
export function sonderSiVisible(lire: () => void, ms: number, doc: DocumentVisible = document): () => void {
  let minuteur: ReturnType<typeof setInterval> | null = null;

  const demarrer = () => {
    if (minuteur === null) minuteur = setInterval(lire, ms);
  };
  const arreter = () => {
    if (minuteur !== null) {
      clearInterval(minuteur);
      minuteur = null;
    }
  };
  const auChangement = () => {
    if (doc.visibilityState === "visible") {
      arreter();
      lire();
      demarrer();
    } else {
      arreter();
    }
  };

  if (doc.visibilityState === "visible") demarrer();
  doc.addEventListener("visibilitychange", auChangement);
  return () => {
    arreter();
    doc.removeEventListener("visibilitychange", auChangement);
  };
}
