/**
 * V3.2-218 — Le repos court quand le personnage se repose dans le récit, et
 * Restauration magique. Comme le repos long (`sleepRest.ts`), le repos vient
 * TOUJOURS de la phrase du joueur, jamais de la narration (ADR 0112). Le
 * moteur décide seul : une heure au moins, jamais en combat. Fonctions pures.
 */

/** Règles 2024 : un repos court dure au moins une heure. */
export const SHORT_REST_MIN_MINUTES = 60;

function sansAccents(texte: string): string {
  return texte.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Les répliques entre guillemets sont des paroles : « repose-toi » ne fait reposer personne. */
function sansParoles(texte: string): string {
  return texte.replace(/«[^»]*»/g, " ").replace(/"[^"]*"/g, " ").replace(/“[^”]*”/g, " ");
}

const REPOS = [
  /\brepos court\b/,
  /\bcourt repos\b/,
  /\b(je|on|nous|il|elle|iel) (me|se|nous) repos(e|ons|er)\b/,
  /\bme reposer\b/,
  /\bnous reposer\b/,
  /\b(fais|fait|faisons|faire|prends|prend|prenons|prendre) une pause\b/,
  /\bje (souffle|reprends mon souffle)\b/,
];

const NEGATION = [/\bsans (me |nous |se )?repos/, /\bsans pause\b/, /\bpas (de|le temps de) (me |nous )?repos/];

/** Le joueur a-t-il écrit que son personnage se repose un moment ? Le sommeil est l'affaire du repos long. */
export function reposCourtDemande(texteJoueur: string): boolean {
  const texte = sansAccents(sansParoles(texteJoueur));
  if (NEGATION.some((re) => re.test(texte))) return false;
  return REPOS.some((re) => re.test(texte));
}

export type IssueReposCourt = "applique" | "trop_court";

/** Combien de temps passe, et si cette pause vaut un repos court. `null` : rien à décider. */
export function decideShortRest(input: { demande: boolean; minutesEcrites: number | null; enCombat: boolean }): { minutes: number; repos: IssueReposCourt } | null {
  if (!input.demande || input.enCombat) return null;
  const minutes = input.minutesEcrites ?? SHORT_REST_MIN_MINUTES;
  return { minutes, repos: minutes < SHORT_REST_MIN_MINUTES ? "trop_court" : "applique" };
}

const MOTS_NOMBRES: Record<string, number> = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6 };

/**
 * Les dés de vie dépensés : « en dépensant N dés de vie » ou « sans dé de vie »
 * si le joueur le dit ; sinon autant que la blessure en absorbe en moyenne
 * (au moins un s'il manque des PV), pour soigner sans gâcher. Le plus gros dé d'abord.
 */
export function hitDiceForShortRest(p: { missing: number; available: Readonly<Record<string, number>>; conMod: number; texte: string }): Record<string, number> {
  const texte = sansAccents(p.texte);
  if (/\bsans (de|des|aucun de) de vie\b/.test(texte) || /\baucun de de vie\b/.test(texte)) return {};
  const nomme = /\b(\d+|un|une|deux|trois|quatre|cinq|six) des? de vie\b/.exec(texte);
  const voulu = nomme ? (Number(nomme[1]) || MOTS_NOMBRES[nomme[1]!] || 0) : null;
  if (voulu === null && p.missing <= 0) return {};
  const des = Object.entries(p.available)
    .filter(([, n]) => n > 0)
    .map(([cle, n]) => ({ cle, n, faces: Number(cle.replace("d", "")) || 0 }))
    .sort((a, b) => b.faces - a.faces);
  let reste = voulu ?? Infinity;
  let manque = p.missing;
  const out: Record<string, number> = {};
  for (const d of des) {
    const moyenne = Math.max(1, (d.faces + 1) / 2 + p.conMod);
    const parBlessure = voulu === null ? Math.max(manque > 0 ? 1 : 0, Math.floor(manque / moyenne)) : Infinity;
    const pris = Math.min(d.n, reste, parBlessure);
    if (pris <= 0) continue;
    out[d.cle] = pris;
    reste -= pris;
    manque -= pris * moyenne;
    if (reste <= 0 || (voulu === null && manque <= 0)) break;
  }
  return out;
}

/**
 * Restauration magique : les emplacements dépensés rendus au repos court —
 * niveaux cumulés au plus la moitié du niveau de magicien (arrondie au
 * supérieur), aucun du 6e niveau ou plus. Le plus haut d'abord : un
 * emplacement du 2e vaut mieux que deux du 1er à niveaux égaux (décision de
 * l'auteur, 7 décembre : le moteur choisit, pas d'écran).
 */
export function arcaneRecoverySlots(p: { used: Readonly<Record<string, number>>; wizardLevel: number }): Record<string, number> {
  let budget = Math.ceil(p.wizardLevel / 2);
  const out: Record<string, number> = {};
  for (let niveau = 5; niveau >= 1; niveau--) {
    let depenses = p.used[String(niveau)] ?? 0;
    while (depenses > 0 && budget >= niveau) {
      out[String(niveau)] = (out[String(niveau)] ?? 0) + 1;
      depenses -= 1;
      budget -= niveau;
    }
  }
  return out;
}

/** La phrase du repos court pour les changements du tour. */
export function phraseReposCourt(issue: IssueReposCourt, soins: number | null): string {
  if (issue === "trop_court") return "Moins d'une heure de pause : ce n'est pas un repos court.";
  return `Repos court${soins !== null && soins > 0 ? ` : ${soins} PV regagnés par les dés de vie` : ""} ; les ressources du repos court sont restaurées.`;
}
