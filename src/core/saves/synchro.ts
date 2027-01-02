/**
 * V5-5 — quelle partie solo passe d'une base à l'autre, et dans quel sens.
 * Pur : des versions courtes en entrée (le dernier événement, le nombre de
 * tours), des tâches en sortie. Ce n'est qu'un pronostic bon marché : la
 * reprise compare ensuite les deux journaux (`compareSaves`), et elle seule
 * décide d'écrire.
 */
export type Sens = "descendre" | "monter";
export const SENS_INVERSE: Readonly<Record<Sens, Sens>> = { descendre: "monter", monter: "descendre" };

export interface VersionCourte {
  readonly id: string;
  readonly nom: string;
  readonly tete: string | null;
  readonly tour: number;
  /** La date du dernier événement ; `null` : rien ne s'est encore joué. */
  readonly dernier: string | null;
}

/** Où en est chaque côté d'une partie qui a avancé des deux. */
export type Divergence = Readonly<Record<"table" | "machine", { readonly tour: number; readonly date: string | null }>>;

/** Ce que la machine retient d'un échange : les deux têtes vues, et ce qui reste à faire. */
export interface EntreeDeSynchro {
  readonly table: string | null;
  readonly machine: string | null;
  /** `images` : la partie est passée dans le sens `sens`, pas encore toutes ses images. */
  readonly etat: "a_jour" | "images" | "divergente" | "refusee";
  readonly sens: Sens;
  readonly divergence?: Divergence | undefined;
}
export type RegistreDeSynchro = Readonly<Record<string, EntreeDeSynchro>>;

export interface Tache {
  readonly id: string;
  readonly sens: Sens;
  /** Ce que la personne a tranché devant une divergence. */
  readonly choix?: "fichier" | "copie";
  /** Les deux têtes au moment du pronostic, pour retenir un refus. */
  readonly vues?: { readonly table: string | null; readonly machine: string | null };
}

/**
 * Ne regarde que les parties de la machine : celles restées en ligne
 * descendent par un geste (V5-74). Une partie jouée à l'instant attend le
 * passage suivant : son tour s'écrit peut-être encore.
 */
export function partiesAEchanger(p: { machine: readonly VersionCourte[]; table: readonly VersionCourte[]; registre: RegistreDeSynchro; maintenant: number; calmeMs: number }): Tache[] {
  const enLigne = new Map(p.table.map((v) => [v.id, v]));
  const trembleEncore = (v: VersionCourte) => v.dernier !== null && p.maintenant - Date.parse(v.dernier) < p.calmeMs;
  return p.machine.flatMap((ici): Tache[] => {
    const la = enLigne.get(ici.id);
    const vue = p.registre[ici.id];
    if (ici.tour === 0 || trembleEncore(ici) || (la && trembleEncore(la))) return [];
    // Connue des deux côtés, puis absente en ligne : elle y a été supprimée. Elle n'y revient pas toute seule.
    const tache = (sens: Sens): Tache[] => [{ id: ici.id, sens, vues: { table: la?.tete ?? null, machine: ici.tete } }];
    if (!la) return vue && (vue.table !== null || vue.machine === ici.tete) ? [] : tache("monter");
    if (la.tete === ici.tete) return vue?.etat === "images" ? tache(vue.sens) : [];
    // Déjà dit à la personne, et rien n'a bougé depuis : on ne relit pas la partie entière pour le redire.
    if (vue && (vue.etat === "divergente" || vue.etat === "refusee") && vue.table === la.tete && vue.machine === ici.tete) return [];
    if (vue && vue.table === la.tete) return tache("monter");
    if (vue && vue.machine === ici.tete) return tache("descendre");
    return tache(la.tour > ici.tour ? "descendre" : "monter");
  });
}

/** Les versions remplacées qu'on garde, de la plus récente à la plus ancienne ; le reste s'efface. Un nom commence par sa date. */
export const VERSIONS_GARDEES = 3;
export const aEffacer = (noms: readonly string[]): string[] => [...noms].sort().reverse().slice(VERSIONS_GARDEES);
