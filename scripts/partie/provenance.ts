import { phrasesDuFait } from "./releve";

/**
 * V4-262 — D'où vient chaque phrase montrée. `scripts/apercu-partie.mjs`
 * enveloppe, dans l'empaquetage du banc seulement, les fonctions du noyau et
 * des services : la première qui rend une phrase en est la source. L'app n'en
 * sait rien, et rien n'est à tenir à jour quand un module apparaît.
 */
export interface Source {
  /** `core/worldgen/events#phraseDeLEvenement`. */
  fonction: string;
  /** Le genre porté par l'objet qui contenait la phrase (`emeute`, `foire`…), quand il en a un. */
  genre: string | null;
}

const LONGUEUR_MIN = 8;
const PROFONDEUR = 5;
const ELEMENTS = 400;

let actif = false;
/**
 * Les phrases d'aujourd'hui, puis celles de la veille : l'écran se recompose à
 * chaque tour, une phrase montrée vient d'être produite. Tout garder remplissait
 * la mémoire en cinquante jours, et ralentissait la recherche.
 */
let sources = new Map<string, Source>();
let deLaVeille = new Map<string, Source>();
export function changerDeJour(): void {
  deLaVeille = sources;
  sources = new Map();
}

const genreDe = (o: Record<string, unknown>): string | null => {
  for (const cle of ["genre", "kind", "key", "type"]) if (typeof o[cle] === "string") return o[cle];
  return null;
};

function noter(valeur: unknown, fonction: string, genre: string | null, profondeur: number): void {
  if (typeof valeur === "string") {
    // Un texte de plusieurs phrases est noté entier et phrase par phrase : le relevé les compte une par une.
    for (const texte of [valeur, ...phrasesDuFait(valeur)]) {
      if (texte.length >= LONGUEUR_MIN && texte.includes(" ") && !sources.has(texte)) sources.set(texte, { fonction, genre });
    }
    return;
  }
  if (profondeur === 0 || typeof valeur !== "object" || valeur === null) return;
  if (Array.isArray(valeur)) {
    for (const v of valeur.slice(0, ELEMENTS)) noter(v, fonction, genre, profondeur - 1);
    return;
  }
  if (Object.getPrototypeOf(valeur) !== Object.prototype) return;
  const ici = genreDe(valeur as Record<string, unknown>) ?? genre;
  for (const v of Object.values(valeur).slice(0, ELEMENTS)) noter(v, fonction, ici, profondeur - 1);
}

type Fonction = (...args: unknown[]) => unknown;
Object.assign(globalThis, {
  __suivre: (f: Fonction, nom: string): Fonction =>
    function suivie(this: unknown, ...args: unknown[]): unknown {
      const rendu = f.apply(this, args);
      if (!actif) return rendu;
      // Une fonction qui met un objet en phrase (`eventPhrase(evenement)`) : le genre est celui de l'objet reçu.
      const recu = typeof rendu === "string" && typeof args[0] === "object" && args[0] !== null ? genreDe(args[0] as Record<string, unknown>) : null;
      if (rendu instanceof Promise) {
        return rendu.then((v) => {
          noter(v, nom, null, PROFONDEUR);
          return v;
        });
      }
      noter(rendu, nom, recu, PROFONDEUR);
      return rendu;
    },
});

export function suivreLesPhrases(oui: boolean): void {
  actif = oui;
}

const vues = new Map<string, Source>();
/** La source d'une phrase montrée : elle-même, sinon la plus longue phrase notée qu'elle contient. */
export function sourceDe(phrase: string): Source {
  const connue = vues.get(phrase);
  if (connue) return connue;
  let trouvee = sources.get(phrase) ?? deLaVeille.get(phrase);
  if (!trouvee) {
    let longueur = 0;
    for (const generation of [sources, deLaVeille]) {
      for (const [texte, source] of generation) {
        if (texte.length > longueur && texte.length < phrase.length && phrase.includes(texte)) {
          longueur = texte.length;
          trouvee = source;
        }
      }
    }
  }
  const rendue = trouvee ?? { fonction: "(source inconnue)", genre: null };
  vues.set(phrase, rendue);
  return rendue;
}
