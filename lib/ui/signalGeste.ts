/**
 * V3.2-245 — « un geste vient de changer la partie », dit par un écran qui
 * n'est pas dans l'arbre de l'écran solo. Les bandeaux de réaction et de
 * sauvegarde vivent dans la coquille de l'app (`AppShell`), au-dessus de la
 * page : ils ne voient pas `SoloContexte`. Répondre à l'un d'eux peut changer
 * les PV (la fiche) et ajouter au fil (la reprise d'un tour, le tour des PNJ
 * qui continue) ; le solo ne sondant plus, il l'apprend par ce signal, que
 * `SoloShell` écoute. Un événement du navigateur, rien qui parte au serveur.
 */
const NOM = "creadonjon:geste";

/** La cible par défaut : la fenêtre, absente hors navigateur (rien à prévenir alors). */
function cibleParDefaut(): EventTarget | null {
  return typeof window === "undefined" ? null : window;
}

export function signalerGeste(cible: EventTarget | null = cibleParDefaut()): void {
  cible?.dispatchEvent(new Event(NOM));
}

/** Rend la fonction qui arrête l'écoute (à appeler au démontage). */
export function ecouterGestes(apres: () => void, cible: EventTarget | null = cibleParDefaut()): () => void {
  if (!cible) return () => {};
  cible.addEventListener(NOM, apres);
  return () => cible.removeEventListener(NOM, apres);
}
