import { pratiquer, type CatalogueDeCompetences } from "./competences";
import { joursDemandes, motsDe } from "./fabrication";
import { HEURES_PAR_JOUR, niveauDe, type PratiqueGardee, type PratiqueSousDons, type SourceDHeures } from "./pratique";
import type { SceneState } from "./scene";

/**
 * V5-29 (`specs/regles-sans-classes.md` §3.3) — s'entraîner : une compétence,
 * une source (quelqu'un, un livre, soi-même), des journées de huit heures. Les
 * heures passent par `pratiquer`, comme celles d'un jet : un seul journal.
 * Module PUR.
 */

/** Au plus une saison par tour : plus long, on le redemande, et le monde a eu le temps de répondre. */
export const JOURS_MAX_D_ENTRAINEMENT = 90;
/** Avec la faim et la soif, le bilan des journées s'arrête à trente (`survival.ts`). */
export const JOURS_MAX_AVEC_LA_FAIM = 30;

// ——— Les livres (§3.1) ————————————————————————————————————————————————————————

/** Au-delà de ce niveau, ce n'est plus un livre, c'est un traité *(choix maison)*. */
export const NIVEAU_D_UN_TRAITE = 7;
export const LIRE_UN_LIVRE = 4;
export const LIRE_UN_TRAITE = 6;
/** Le niveau de langue qu'il faut pour étudier un ouvrage de ce niveau. */
export const langueRequise = (niveau: number): number => (niveau >= NIVEAU_D_UN_TRAITE ? LIRE_UN_TRAITE : LIRE_UN_LIVRE);

/** Ce qu'une bibliothèque de ce niveau enseigne à qui lit sa langue à ce niveau ; `null` : rien. */
export const niveauLisible = (rayons: number, langue: number): number | null => (langue < LIRE_UN_LIVRE ? null : langue < LIRE_UN_TRAITE ? Math.min(rayons, NIVEAU_D_UN_TRAITE - 1) : rayons);

/** Le niveau de la meilleure personne à enseigner dans une ville de cette taille, et de ses livres : 2 à cent personnes, 4 à mille, 6 à dix mille, 9 au plus *(à régler)*. */
export const niveauDeLaVille = (population: number): number => (population < 100 ? 0 : Math.min(9, Math.floor(2 * Math.log10(population) + 1e-9) - 2));

// ——— La phrase ————————————————————————————————————————————————————————————————

export type CommentSEntrainer = "livre" | "maitre" | "seul";
export interface ParoleDEntrainement {
  /** `null` : la phrase ne le dit pas. */
  jours: number | null;
  comment: CommentSEntrainer;
  /** On demande à quelqu'un d'enseigner : si la phrase ne nomme rien de connu, elle parle d'autre chose. */
  demande?: true;
}

const NET = / (?:m entraine|m entrainer|m exerce|m exercer|poursuis mon entrainement|reprends mon entrainement) /;
/** Ces verbes ne parlent d'un entraînement que si la phrase compte des journées. */
const AVEC_DES_JOURS = / (?:etudie|etudier|pratique|travaille|travailler|apprends|apprendre|perfectionne|prends des lecons|suis des lecons|suis les lecons) /;
/** « Je demande à un maître de m'enseigner la forge » : se dit sans compter les journées. */
const DEMANDE = / (?:m enseigner|m enseigne|m apprendre|m apprenne) /;

function joursEcrits(t: string): number | null {
  const unite = (mot: string) => (mot.startsWith("mois") ? 30 : 7);
  const m = / (\d{1,3}|une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix) (semaines?|mois) /.exec(t);
  if (m) {
    const petits = ["", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix"];
    const n = /^\d+$/.test(m[1]!) ? Number(m[1]) : Math.max(1, petits.indexOf(m[1]!));
    return n * unite(m[2]!) || null;
  }
  if (/ (?:toute la|la) saison | une saison /.test(t)) return JOURS_MAX_D_ENTRAINEMENT;
  const jours = joursDemandes(t);
  return jours === Infinity ? JOURS_MAX_D_ENTRAINEMENT : jours;
}

/** « Je m'entraîne à l'arc pendant dix jours » ; `null` : la phrase ne parle pas de s'entraîner. */
export function paroleDEntrainement(texte: string): ParoleDEntrainement | null {
  const t = motsDe(texte);
  const jours = joursEcrits(t);
  const demande = DEMANDE.test(t);
  if (!demande && !NET.test(t) && (jours === null || !AVEC_DES_JOURS.test(t))) return null;
  const comment = / (?:livres?|traites?|manuels?|bibliotheque|grimoires?|ouvrages?) /.test(t) ? "livre" : / (?:maitre|maitresse|professeure?|lecons|instructeur|instructrice) /.test(t) || demande ? "maitre" : "seul";
  return { jours, comment, ...(demande ? { demande } : {}) };
}

/** Le sort que nomme la phrase, son nom entier et le plus long d'abord. */
export const sortNomme = (texte: string, sorts: readonly { cle: string; nom: string }[]): string | null => {
  const t = motsDe(texte);
  return [...sorts].sort((a, b) => b.nom.length - a.nom.length).find((s) => t.includes(` ${motsDe(s.nom).trim()} `))?.cle ?? null;
};

/** « Arcs » et « arc », « Mains nues » et « main nue » : un mot sans son pluriel. */
const singulier = (mot: string): string => mot.replace(/(?<=\p{L}{3})[sx]$/u, "");
const DEVANT = new Set(["a", "au", "aux", "la", "le", "les", "l", "de", "du", "des", "d", "en", "mon", "ma", "mes", "ce", "cette"]);

/** La compétence que nomme la phrase : la première dite après un article, au nom le plus long. `armes` : les noms des armes du sac, et la compétence qui les manie. */
export function competenceDite(texte: string, catalogue: CatalogueDeCompetences, armes: readonly { nom: string; key: string }[] = []): string | null {
  const mots = motsDe(texte).trim().split(" ").map(singulier);
  const morceaux = (nom: string) => [nom, ...nom.split(/ et /i)];
  const noms = [...catalogue.map((c) => ({ key: c.key, nom: c.name })), ...armes].flatMap(({ key, nom }) => morceaux(nom).map((x) => ({ key, mots: motsDe(x).trim().split(" ").map(singulier) })));
  for (let i = 1; i < mots.length; i++) {
    if (!DEVANT.has(mots[i - 1]!)) continue;
    const ici = noms.filter((n) => n.mots[0] && n.mots.every((m, k) => mots[i + k] === m)).sort((a, b) => b.mots.length - a.mots.length)[0];
    if (ici) return ici.key;
  }
  return null;
}

// ——— Les journées —————————————————————————————————————————————————————————————

export interface Entrainement {
  pratique: PratiqueGardee;
  /** Les journées vraiment passées. */
  jours: number;
  /** Les heures créditées à la compétence. */
  heures: number;
  avant: number;
  apres: number;
  /** La source n'a plus rien à apprendre. */
  epuise: boolean;
}

/** Des journées d'entraînement, l'une après l'autre, tant que la source apprend encore. `heures` : la durée de chacune (huit, sauf une séance plus courte). */
export function sEntrainer(p: { catalogue: CatalogueDeCompetences; pratique: PratiqueGardee | undefined; key: string; source: SourceDHeures; jours: number; depuis: number; heures?: number; dons?: PratiqueSousDons }): Entrainement {
  const debut = p.pratique ?? { hours: {} };
  const acquises = debut.hours[p.key] ?? 0;
  const pleine = p.dons?.heuresParJour ?? HEURES_PAR_JOUR;
  let pratique = debut;
  let jours = 0;
  let epuise = false;
  while (jours < p.jours) {
    const jour = `scene:${p.depuis + jours}`;
    const suite = pratiquer(p.catalogue, pratique, { key: p.key, heures: p.heures ?? pleine, jour, sources: [p.source], ...(p.dons ? { dons: p.dons } : {}) });
    // Une journée déjà remplie par des jets passe sans rien ajouter ; une journée libre qui n'apprend rien est la dernière.
    if (!suite && !(pratique.day?.key === jour && pratique.day.hours >= pleine)) {
      epuise = true;
      break;
    }
    pratique = suite ?? pratique;
    jours += 1;
  }
  const total = pratique.hours[p.key] ?? 0;
  return { pratique, jours, heures: Math.round((total - acquises) * 100) / 100, avant: niveauDe(acquises), apres: niveauDe(total), epuise };
}

export type Echeance = "tax" | "call" | "loan";
/** Les journées libres avant ce qui l'attend de plus proche : un impôt, un appel aux armes, un prêt à rendre. `null` : rien ne presse. */
export function avantLEcheance(scene: Pick<SceneState, "time" | "devoirs" | "credits">, pc: string): { jours: number; quoi: Echeance } | null {
  const d = scene.devoirs?.[pc];
  const dates: { jour: number; quoi: Echeance }[] = [
    ...(d?.impot && !d.impot.enCours ? [{ jour: d.impot.limite, quoi: "tax" as const }] : []),
    ...(d?.appel && !d.appel.jure ? [{ jour: d.appel.limite, quoi: "call" as const }] : []),
    ...(scene.credits?.[pc]?.prets ?? []).flatMap((x) => (x.du && !x.enFuite ? [{ jour: x.terme, quoi: "loan" as const }] : [])),
  ];
  // La veille de l'échéance, il lui reste une journée pour s'en occuper ; une date déjà passée ne retient plus personne.
  return dates.flatMap(({ jour, quoi }) => (jour - scene.time.day > 0 ? [{ jours: Math.max(1, jour - scene.time.day - 1), quoi }] : [])).sort((a, b) => a.jours - b.jours)[0] ?? null;
}
