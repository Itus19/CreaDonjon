import { distance, type Point } from "./geometry";

/**
 * V4-197 (Réplique améliorée, Illusion guérisseuse) — un effet qui soigne quand il prend fin : le porteur, ou une
 * créature de son camp à `on_end.heal_radius_m` (1,50 m par défaut) de l'objet de sort que sa règle a posé, récupère
 * `on_end.heal_near_own_object` PV (un nombre figé à la pose, `frozen_modifiers`). Esquisse A, choix de l'auteur
 * (23 décembre) : le porteur choisit. À la table, une demande lui est faite, le plus blessé déjà coché, et sans
 * réponse avant la fin du tour il est soigné ; en solo, le plus blessé, sauf si une phrase a nommé quelqu'un. PUR.
 */
export const CIBLE_SOIN_DE_FIN = "on_end.heal_near_own_object";
export const CIBLE_RAYON_DU_SOIN = "on_end.heal_radius_m";

export interface CandidatAuSoin {
  cle: string;
  pv: number | null;
  pvMax: number | null;
  pos: Point | null;
}

const manque = (c: CandidatAuSoin) => (c.pv !== null && c.pvMax !== null ? Math.max(0, c.pvMax - c.pv) : 0);

/** Qui peut être soigné : le porteur, puis ses alliés à portée de l'objet ; le plus blessé en tête (le porteur à égalité). */
export function candidatsAuSoin(p: { porteur: CandidatAuSoin; allies: readonly CandidatAuSoin[]; objet: Point | null; rayonM: number }): CandidatAuSoin[] {
  const pres = p.objet === null ? [] : p.allies.filter((a) => a.pos !== null && distance(a.pos, p.objet!) <= p.rayonM + 1e-9);
  return [p.porteur, ...pres].map((c, i) => ({ c, i })).sort((a, b) => manque(b.c) - manque(a.c) || a.i - b.i).map((x) => x.c);
}

/** Le choix d'office : le plus blessé, le porteur à égalité ; personne de blessé, aucun soin. */
export function soigneALaFin(p: { porteur: CandidatAuSoin; allies: readonly CandidatAuSoin[]; objet: Point | null; rayonM: number }): string | null {
  const premier = candidatsAuSoin(p)[0];
  return premier && manque(premier) > 0 ? premier.cle : null;
}

/** L'offre de la table : sa règle porte ce préfixe (`soigner--<règle>`), reconnue sans nommer la règle. */
const PREFIXE_SOIN = "soigner--";
export const regleDeSoin = (ruleKey: string): string => `${PREFIXE_SOIN}${ruleKey}`;
export function regleQuiSoigne(regle: string): string | null {
  return regle.startsWith(PREFIXE_SOIN) && regle.length > PREFIXE_SOIN.length ? regle.slice(PREFIXE_SOIN.length) : null;
}

/**
 * Le soin en attente de réponse, gardé sur la ligne du porteur (`turn_usage.once`, valeurs courtes) : l'objet est déjà
 * parti quand on répond, d'où les lignes possibles figées, une clé chacune (`soin-de-fin:<règle>:<ligne>` = rang) ; le
 * soin lui-même sous `soin-de-fin:<règle>` = `<tour>|<PV>`.
 */
const PREFIXE_ATTENTE = "soin-de-fin:";
export interface SoinEnAttente {
  ruleKey: string;
  stamp: string;
  montant: number;
  /** La plus blessée en tête. */
  ids: string[];
}
export const cleDuSoinEnAttente = (ruleKey: string): string => `${PREFIXE_ATTENTE}${ruleKey}`;

/** Les clés à poser pour un soin en attente. */
export function clesDuSoinEnAttente(s: SoinEnAttente): Record<string, string> {
  return { [cleDuSoinEnAttente(s.ruleKey)]: `${s.stamp}|${s.montant}`, ...Object.fromEntries(s.ids.map((id, i) => [`${cleDuSoinEnAttente(s.ruleKey)}:${id}`, String(i)])) };
}

/** Les clés sans ce soin en attente (la réponse, ou la fin du tour, le retirent). */
export function sansLeSoinEnAttente(once: Readonly<Record<string, string>>, ruleKey: string): Record<string, string> {
  const cle = cleDuSoinEnAttente(ruleKey);
  return Object.fromEntries(Object.entries(once).filter(([k]) => k !== cle && !k.startsWith(`${cle}:`)));
}

export function soinsEnAttente(once: Readonly<Record<string, string>>): SoinEnAttente[] {
  return Object.entries(once).flatMap(([cle, valeur]) => {
    if (!cle.startsWith(PREFIXE_ATTENTE)) return [];
    const ruleKey = cle.slice(PREFIXE_ATTENTE.length);
    if (ruleKey.includes(":")) return [];
    const [stamp, montant] = valeur.split("|");
    const n = Number(montant);
    if (!stamp || !Number.isFinite(n)) return [];
    const ids = Object.entries(once)
      .filter(([k]) => k.startsWith(`${cle}:`))
      .sort((a, b) => Number(a[1]) - Number(b[1]))
      .map(([k]) => k.slice(cle.length + 1));
    return [{ ruleKey, stamp, montant: n, ids }];
  });
}

/** Solo : « je soignerai Ysolde » — le présent dont un mot du nom (trois lettres ou plus) suit « soign… ». */
export function soinNommeDansLaPhrase(phrase: string, noms: readonly string[]): string | null {
  const plat = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const p = plat(phrase);
  const i = p.search(/\bsoign/);
  if (i < 0) return null;
  const reste = p.slice(i);
  return noms.find((nom) => plat(nom).split(/[^a-z0-9]+/).some((mot) => mot.length >= 3 && new RegExp(`\\b${mot}\\b`).test(reste))) ?? null;
}
