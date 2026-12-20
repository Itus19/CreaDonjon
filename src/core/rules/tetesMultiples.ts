/**
 * V4-184 — les Têtes multiples de l'hydre (SRD 5.2.1) : elle mord autant de
 * fois qu'elle a de têtes ; une tête meurt quand elle subit 25 dégâts ou plus
 * dans un même tour ; à la fin de son tour, deux têtes repoussent pour chaque
 * tête morte depuis son dernier tour, sauf si elle a subi du feu, et elle
 * regagne 20 PV ; sans tête, elle meurt.
 *
 * L'état des têtes est un fait de jeu, la marque `tetes:<vivantes>:<mortes>:<repère>`
 * de sa ligne de combat : `repère`, ses PV à la fin du dernier tour compté, dit
 * les dégâts subis pendant le tour suivant (règle 16 : rien de dérivé n'est
 * stocké, les têtes ne se recalculent pas).
 *
 * Module PUR (règle 19).
 */

const NOMBRES: Readonly<Record<string, number>> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const nombre = (mot: string): number | null => NOMBRES[mot.toLowerCase()] ?? (/^\d+$/.test(mot) ? Number(mot) : null);

const TYPES: Readonly<Record<string, string>> = { fire: "fire", cold: "cold", acid: "acid", lightning: "lightning", radiant: "radiant", necrotic: "necrotic" };

export interface ProfilDeTetes {
  nom: string;
  initiales: number;
  /** Les dégâts d'un même tour qui tuent une tête. */
  seuil: number;
  /** Les têtes qui repoussent pour chaque tête morte. */
  repousse: number;
  /** Les types de dégâts subis depuis son dernier tour qui empêchent la repousse. */
  arretePar: string[];
  /** Les PV regagnés quand des têtes repoussent. */
  soin: number;
}

/** Le trait « Multiple Heads » d'une fiche ; `null` si la fiche ne l'a pas, ou s'il ne se lit pas entier. */
export function tetesMultiplesDe(traits: readonly { name: string; text: string }[]): ProfilDeTetes | null {
  for (const t of traits) {
    const x = t.text.replace(/\s+/g, " ");
    const initiales = /\bhas (\w+) heads\b/i.exec(x);
    const seuil = /takes (\d+) damage or more on a single turn, one of its heads dies/i.exec(x);
    const repousse = /grows (\w+) heads for each of its heads that died/i.exec(x);
    if (!initiales || !seuil || !repousse) continue;
    const n = nombre(initiales[1]!);
    const r = nombre(repousse[1]!);
    if (n === null || r === null) continue;
    const arret = /unless it has taken (\w+) damage since its last turn/i.exec(x);
    const soin = /regains (\d+) Hit Points when it grows new heads/i.exec(x);
    return {
      nom: t.name,
      initiales: n,
      seuil: Number(seuil[1]),
      repousse: r,
      arretePar: arret && TYPES[arret[1]!.toLowerCase()] ? [TYPES[arret[1]!.toLowerCase()]!] : [],
      soin: soin ? Number(soin[1]) : 0,
    };
  }
  return null;
}

/** « The hydra makes as many Bite attacks as it has heads. » → « Bite » ; `null` sinon. */
export function morsuresParTete(texteDeMultiattaque: string): string | null {
  return /makes as many (.+?) attacks as it has heads/i.exec(texteDeMultiattaque.replace(/\s+/g, " "))?.[1]?.trim() ?? null;
}

export interface EtatDesTetes {
  vivantes: number;
  /** Les têtes mortes depuis la fin de son dernier tour. */
  mortes: number;
  /** Ses PV à la fin du dernier tour compté. */
  repere: number;
}

const PREFIXE = "tetes:";

export function marqueDesTetes(e: EtatDesTetes): string {
  return `${PREFIXE}${e.vivantes}:${e.mortes}:${e.repere}`;
}

/** L'état lu sur sa ligne ; sans marque, toutes ses têtes, et le repère à son maximum de PV (elle entre au combat indemne). */
export function etatDesTetes(conditions: readonly string[], p: ProfilDeTetes, pvMax: number): EtatDesTetes {
  const m = conditions.map((c) => /^tetes:(\d+):(\d+):(\d+)$/.exec(c)).find((x) => x !== null);
  return m ? { vivantes: Number(m[1]), mortes: Number(m[2]), repere: Number(m[3]) } : { vivantes: p.initiales, mortes: 0, repere: pvMax };
}

/** La marque des têtes parmi ses états, pour la remplacer. */
export function marqueDesTetesDans(conditions: readonly string[]): string | null {
  return conditions.find((c) => c.startsWith(PREFIXE)) ?? null;
}

/**
 * Un tour s'achève (celui du personnage, d'un PNJ, le sien) : les dégâts subis pendant ce tour, ses PV d'avant moins
 * ceux d'après, tuent une tête s'ils atteignent le seuil (une seule par tour). Sans tête, elle meurt.
 */
export function apresUnTour(e: EtatDesTetes, pv: number, p: ProfilDeTetes): { etat: EtatDesTetes; teteMorte: boolean; morte: boolean } {
  const teteMorte = e.vivantes > 0 && e.repere - pv >= p.seuil;
  const vivantes = teteMorte ? e.vivantes - 1 : e.vivantes;
  return { etat: { vivantes, mortes: e.mortes + (teteMorte ? 1 : 0), repere: pv }, teteMorte, morte: teteMorte && vivantes === 0 };
}

/** À la fin de son tour : la repousse (sauf après du feu) et son soin, borné à son maximum ; le compte des mortes repart à zéro. */
export function finDeSonTour(e: EtatDesTetes, p: ProfilDeTetes, x: { feu: boolean; pv: number; pvMax: number }): { etat: EtatDesTetes; poussees: number; soin: number } {
  const pousse = e.vivantes > 0 && e.mortes > 0 && !x.feu;
  const poussees = pousse ? e.mortes * p.repousse : 0;
  const soin = pousse ? Math.max(0, Math.min(p.soin, x.pvMax - x.pv)) : 0;
  return { etat: { vivantes: e.vivantes + poussees, mortes: 0, repere: x.pv + soin }, poussees, soin };
}

// ---------------------------------------------------------------------------
// V4-184 : Têtes réactives (« For each head the hydra has beyond one, it gets an extra Reaction that can be used only
// for Opportunity Attacks »)
// ---------------------------------------------------------------------------

/** La clé, dans `turn_usage.once`, des réactions de plus dépensées : sa valeur `"<round>:<nombre>"`. */
export const CLE_TETES_REACTIVES = "tetes_reactives";

export function tetesReactivesDe(traits: readonly { name: string; text: string }[]): boolean {
  return traits.some((t) => /For each head the [\w' -]+ has beyond one, it gets an extra Reaction that can be used only for Opportunity Attacks/i.test(t.text));
}

/** Les réactions de plus déjà dépensées ce round. */
function dejaDepensees(once: Readonly<Record<string, string>>, round: number): number {
  const v = once[CLE_TETES_REACTIVES];
  if (!v) return 0;
  const [r, n] = v.split(":");
  return r === String(round) ? Number(n) || 0 : 0;
}

/**
 * Une attaque d'opportunité possible ce round : sa réaction ordinaire (`ordinaire`), sinon une réaction de plus par
 * tête vivante au-delà de la première (`parTete`) ; `null` : plus rien.
 */
export function reactionDOpportunite(p: { reactionLibre: boolean; once: Readonly<Record<string, string>>; round: number; vivantes: number }): "ordinaire" | "parTete" | null {
  if (p.reactionLibre) return "ordinaire";
  return dejaDepensees(p.once, p.round) < Math.max(0, p.vivantes - 1) ? "parTete" : null;
}

/** `once` après une réaction de plus dépensée. */
export function depenserUneTeteReactive(once: Readonly<Record<string, string>>, round: number): Record<string, string> {
  return { ...once, [CLE_TETES_REACTIVES]: `${round}:${dejaDepensees(once, round) + 1}` };
}
