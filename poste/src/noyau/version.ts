/**
 * ADR 0197 — quelle version publier après une fusion, et s'il y a lieu. Pur :
 * `poste/scripts/choisir-version.mjs` lit Git et applique la réponse.
 */
type Numero = readonly [number, number, number];

function lire(texte: string): Numero | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(texte);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

function comparer(a: Numero, b: Numero): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

/** La plus haute étiquette `vX.Y.Z`, ou rien si aucune version n'est publiée. */
export function dernierePubliee(etiquettes: readonly string[]): string | null {
  let haute: { nom: string; numero: Numero } | null = null;
  for (const nom of etiquettes) {
    const numero = nom.startsWith("v") ? lire(nom) : null;
    if (numero && (!haute || comparer(numero, haute.numero) > 0)) haute = { nom, numero };
  }
  return haute?.nom ?? null;
}

/** Le numéro écrit dans `poste/package.json` s'il est en avance ; sinon le dernier publié, plus un. */
export function versionSuivante(derniere: string | null, duPaquet: string): string {
  const paquet = lire(duPaquet);
  if (!paquet) throw new Error(`poste/package.json : « ${duPaquet} » n'est pas une version X.Y.Z.`);
  const publiee = derniere ? lire(derniere) : null;
  if (!publiee || comparer(paquet, publiee) > 0) return paquet.join(".");
  return `${publiee[0]}.${publiee[1]}.${publiee[2] + 1}`;
}

/** Ce qui n'entre pas dans l'app installée : publier pour cela ferait télécharger deux fois la même. */
const HORS_DE_LAPP = [/^docs\//, /^specs\//, /^\.claude\//, /^\.github\//, /\.md$/, /\.test\.tsx?$/];

export function changeLApp(fichiers: readonly string[]): boolean {
  return fichiers.some((f) => !HORS_DE_LAPP.some((motif) => motif.test(f)));
}
