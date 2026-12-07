/**
 * V3.2-264 (reprend V3.1-229) — le récapitulatif des tests sautés, en fin de
 * suite. Un test sauté ne vérifie rien ; jusqu'ici, il ne laissait qu'un
 * « 5 skipped » dans une ligne de bilan que personne ne lit.
 *
 * Ce fichier est PUR : il reçoit la liste des tests sautés et rend les lignes
 * à afficher. Le rapporteur Vitest (`rapporteur.ts`) collecte, celui-ci range.
 *
 * Trois raisons possibles, rangées dans cet ordre :
 * 1. Une NOTE, passée par le test lui-même (`ctx.skip("…")`) : la condition
 *    a été vérifiée au moment du test. C'est le cas « la variable est posée
 *    mais le service ne répond pas » (fournisseur d'IA injoignable, fonction
 *    absente de la base).
 * 2. Des VARIABLES D'ENVIRONNEMENT absentes que le fichier lit : le cas
 *    « rien n'est configuré » (`describe.skipIf(!hasCreds)`).
 * 3. Aucune des deux : un saut sans raison connue, typiquement un `.skip`
 *    oublié. C'est le plus suspect, il est donc nommé à part.
 *
 * Un test que Vitest marque « sauté » parce que le montage de son bloc a
 * échoué (`beforeAll` qui lève) n'est pas un saut : le fichier est déjà en
 * échec. Il est compté à part, pour ne pas passer pour un `.skip` oublié
 * (constaté à la première suite complète : `aiProposals`, 6 tests).
 */

/** Un test sauté, tel que le rapporteur le décrit. */
export type TestSaute = {
  /** Chemin du fichier, relatif à la racine du dépôt. */
  fichier: string;
  /** `todo` pour un test à écrire, `skip` pour tout autre saut. */
  mode: "skip" | "todo";
  /** La note de `ctx.skip(note)`, s'il y en a une. */
  note?: string;
  /** Vrai quand un bloc parent a échoué à son montage (`beforeAll`). */
  montageEchoue?: boolean;
};

/** Combien de noms de fichiers on cite par groupe avant de résumer. */
const FICHIERS_CITES = 6;

/**
 * Les variables d'environnement qu'un fichier de test lit (`process.env.X`)
 * et qui manquent. Une variable posée mais vide compte comme absente, comme
 * dans les `Boolean(...)` des tests.
 */
export function variablesManquantes(source: string, env: Readonly<Record<string, string | undefined>>): string[] {
  const lues = new Set<string>();
  for (const m of source.matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/g)) lues.add(m[1]);
  return [...lues].filter((nom) => !env[nom]).sort();
}

function nomCourt(fichier: string): string {
  const base = fichier.split("/").pop() ?? fichier;
  return base.replace(/(\.integration|\.eval\.integration)?\.test\.ts$/, "");
}

function listeFichiers(fichiers: readonly string[]): string {
  const noms = [...new Set(fichiers)].map(nomCourt).sort();
  if (noms.length <= FICHIERS_CITES) return noms.join(", ");
  return `${noms.slice(0, FICHIERS_CITES).join(", ")} et ${noms.length - FICHIERS_CITES} autres`;
}

function pluriel(n: number, mot: string): string {
  return `${n} ${mot}${n > 1 ? "s" : ""}`;
}

/** Regroupe des tests par clé, en gardant l'ordre des clés trié. */
function grouper<T>(elements: readonly T[], cle: (e: T) => string): [string, T[]][] {
  const groupes = new Map<string, T[]>();
  for (const e of elements) {
    const k = cle(e);
    const g = groupes.get(k);
    if (g) g.push(e);
    else groupes.set(k, [e]);
  }
  return [...groupes.entries()].sort(([a], [b]) => a.localeCompare(b));
}

/**
 * Les lignes du récapitulatif. Vide quand rien n'a été sauté : une suite
 * complète ne doit rien ajouter à sa sortie.
 *
 * `manquantesDe(fichier)` rend les variables absentes que ce fichier lit
 * (voir `variablesManquantes`) ; injectée pour garder la fonction pure.
 */
export function recapitulerSautes(sautes: readonly TestSaute[], manquantesDe: (fichier: string) => readonly string[]): string[] {
  if (sautes.length === 0) return [];

  const todo = sautes.filter((s) => s.mode === "todo");
  const nonLances = sautes.filter((s) => s.mode !== "todo" && s.montageEchoue);
  const sautesVrais = sautes.filter((s) => s.mode !== "todo" && !s.montageEchoue);
  const avecNote = sautesVrais.filter((s) => s.note);
  const sansNote = sautesVrais.filter((s) => !s.note);
  const nonConfigures: (TestSaute & { manquantes: string })[] = [];
  const inexpliques: TestSaute[] = [];
  for (const s of sansNote) {
    const manquantes = manquantesDe(s.fichier);
    if (manquantes.length > 0) nonConfigures.push({ ...s, manquantes: manquantes.join(", ") });
    else inexpliques.push(s);
  }

  const lignes: string[] = [];
  if (sautesVrais.length > 0) {
    lignes.push(`${pluriel(sautesVrais.length, "test")} sauté${sautesVrais.length > 1 ? "s" : ""} : rien de cela n'a été vérifié.`);
  }

  if (avecNote.length > 0) {
    lignes.push("  Configuré, mais la condition manquait au moment du test :");
    for (const [note, groupe] of grouper(avecNote, (s) => s.note ?? "")) {
      lignes.push(`    ${note} : ${pluriel(groupe.length, "test")} (${listeFichiers(groupe.map((s) => s.fichier))})`);
    }
  }

  if (nonConfigures.length > 0) {
    lignes.push("  Rien de configuré, variable absente :");
    for (const [manquantes, groupe] of grouper(nonConfigures, (s) => s.manquantes)) {
      const fichiers = new Set(groupe.map((s) => s.fichier)).size;
      lignes.push(`    ${manquantes} : ${pluriel(groupe.length, "test")} dans ${pluriel(fichiers, "fichier")} (${listeFichiers(groupe.map((s) => s.fichier))})`);
    }
  }

  if (inexpliques.length > 0) {
    lignes.push("  Sauté sans raison connue, un « .skip » oublié ? :");
    for (const [fichier, groupe] of grouper(inexpliques, (s) => s.fichier)) {
      lignes.push(`    ${fichier} : ${pluriel(groupe.length, "test")}`);
    }
  }

  if (nonLances.length > 0) {
    lignes.push(`${pluriel(nonLances.length, "test")} non lancé${nonLances.length > 1 ? "s" : ""}, le montage du bloc a échoué (voir FAIL plus haut) : ${listeFichiers(nonLances.map((s) => s.fichier))}.`);
  }

  if (todo.length > 0) {
    lignes.push(`${pluriel(todo.length, "test")} encore à écrire (todo) : ${listeFichiers(todo.map((s) => s.fichier))}.`);
  }

  return lignes;
}
