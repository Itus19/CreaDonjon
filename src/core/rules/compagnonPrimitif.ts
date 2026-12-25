/**
 * V4-197 (Compagnon primitif du Belluaire) — le compagnon qu'une aptitude donne au personnage : une bête qui a sa page
 * du wiki, le suit d'un lieu à l'autre et garde ses blessures d'un combat à l'autre (choix de l'auteur du 25 décembre,
 * comme les morts animés). Au combat, elle n'agit que sur un ordre payé de l'action Bonus du personnage, ou d'une des
 * attaques de son action Attaque ; sans ordre, elle esquive.
 *
 * Tout est déterministe : la phrase dit ce que la personne qui joue veut, le moteur décide (règle 8). Aucun nom
 * d'aptitude ni de créature n'est écrit ici : les fiches au choix viennent de la fiche du personnage (`compagnon`).
 */
import { ABILITIES, type Ability } from "./abilities";
import type { CreatureProfile } from "./convocation";
import type { StatBlockBlockData } from "../schemas/rule-blocks";

/** Ce que la scène garde du compagnon d'un personnage. `pv` : `null` tant qu'il a tous ses PV. */
export interface CompagnonDuPj {
  entityId: string;
  /** La clé de sa fiche de créature (règle), et la variante choisie à l'appel (son type de dégâts). */
  cle: string;
  variante?: string;
  pv: number | null;
  /** Mort : la minute du monde où il est tombé (`enMinutesDuMonde`). */
  mortA?: number;
  /** Un Repos long est passé depuis l'appel : une autre bête peut le remplacer. */
  remplacable?: true;
}

/** Une bête morte depuis moins d'une heure peut être ramenée (une action Magie et un emplacement de sort). */
export const RESTAURATION_MINUTES = 60;

/** Minuscules sans accents ni apostrophe courbe. */
function plat(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").replace(/[’`]/g, "'").toLowerCase();
}

/** Les mots qui nomment une fiche ou une variante : ceux de son nom, de quatre lettres ou plus, hors des mots vides. */
export function motsDuNom(nom: string): string[] {
  const vides = new Set(["bete", "betes", "avec", "dans", "pour"]);
  return [...new Set(plat(nom).split(/[^\p{L}\d]+/u).filter((m) => m.length >= 4 && !vides.has(m)))];
}

const APPELER = /\b(?:convoqu|appel|invoqu|fais venir|faire venir)\w*/;
const COMPAGNON = /\b(?:compagnon|compagne|bete|animal)\b/;

export interface FicheAuChoix {
  cle: string;
  mots: readonly string[];
  variantes: readonly { id: string; mots: readonly string[] }[];
}

/**
 * La phrase appelle-t-elle le compagnon (« j'appelle ma bête des terres, aux crocs perforants ») ? La fiche est celle
 * que la phrase nomme, sinon la première ; la variante (son type de dégâts) de même. `null` : ce n'est pas un appel.
 */
export function appelDuCompagnon(texte: string, fiches: readonly FicheAuChoix[]): { cle: string; variante: string | null; nomme: boolean } | null {
  const t = plat(texte);
  if (fiches.length === 0 || !APPELER.test(t)) return null;
  const nommee = fiches.find((f) => f.mots.some((m) => new RegExp(`\\b${m}\\b`).test(t)));
  if (!nommee && !COMPAGNON.test(t)) return null;
  const fiche = nommee ?? fiches[0]!;
  const variante = fiche.variantes.find((v) => v.mots.some((m) => new RegExp(`\\b${m.slice(0, Math.max(4, m.length - 2))}`).test(t))) ?? fiche.variantes[0] ?? null;
  return { cle: fiche.cle, variante: variante?.id ?? null, nomme: nommee !== undefined };
}

/** « Je ramène ma bête à la vie », « je ranime mon compagnon » : ramener la bête tombée. */
export function rappelDuCompagnon(texte: string): boolean {
  const t = plat(texte);
  return /\b(?:ramen|ranim|restaur|ressuscit|rends? la vie|rendre la vie)\w*/.test(t) && COMPAGNON.test(t);
}

/** Tombée depuis moins d'une heure : elle peut revenir. */
export function restaurable(c: Pick<CompagnonDuPj, "mortA">, maintenant: number): boolean {
  return c.mortA !== undefined && maintenant - c.mortA <= RESTAURATION_MINUTES;
}

export type PaiementDOrdre = "attaque" | "bonus";

/** Ce que la phrase dit payer : « en action bonus », ou « à la place d'une attaque ». `null` : rien de dit. */
export function paiementDemande(texte: string): PaiementDOrdre | null {
  const t = plat(texte);
  if (/\baction bonus\b/.test(t)) return "bonus";
  if (/\b(?:a la place d'une|au lieu d'une|je cede une|en cedant une|une de mes) attaques?\b/.test(t)) return "attaque";
  return null;
}

/**
 * Ce que coûte l'ordre. Une attaque cédée de l'action Attaque n'ordonne que la frappe de la bête ; l'action Bonus
 * ordonne n'importe quelle action. Sans demande : l'attaque cédée si l'action Attaque est en cours et qu'il en reste
 * une, l'action Bonus sinon.
 */
export function paiementDeLOrdre(p: { demande: PaiementDOrdre | null; frappe: boolean; attaqueLibre: boolean; bonusLibre: boolean }): { ok: true; paiement: PaiementDOrdre } | { ok: false; raison: "sans_bonus" | "sans_attaque" | "frappe_seule" } {
  const parBonus = () => (p.bonusLibre ? ({ ok: true, paiement: "bonus" } as const) : ({ ok: false, raison: "sans_bonus" } as const));
  const parAttaque = () => (!p.frappe ? ({ ok: false, raison: "frappe_seule" } as const) : p.attaqueLibre ? ({ ok: true, paiement: "attaque" } as const) : ({ ok: false, raison: "sans_attaque" } as const));
  if (p.demande === "bonus") return parBonus();
  if (p.demande === "attaque") return parAttaque();
  const a = parAttaque();
  return a.ok ? a : parBonus();
}

export type ActionCommuneDuCompagnon = "dodge" | "disengage" | "dash" | "help";

/** L'action commune que la phrase demande en plus de l'ordre (« … puis se désengage ») ; `null` : aucune. */
export function actionCommuneDemandee(texte: string): ActionCommuneDuCompagnon | null {
  const t = plat(texte);
  if (/\b(?:se )?desengag\w*/.test(t)) return "disengage";
  if (/\besquiv\w*/.test(t)) return "dodge";
  if (/\b(?:fonce|foncer|sprint\w*|pointe|course)\b/.test(t)) return "dash";
  if (/\b(?:aide|aider|soutien|soutenir|soutient)\b/.test(t)) return "help";
  return null;
}

/** « dégâts de force », « frappe de force » : la bête frappe en force plutôt que de son type habituel. */
export function forceDemandee(texte: string): boolean {
  return /\bde force\b/.test(plat(texte));
}

const CARAC_FR: Record<string, Ability> = { force: "str", dexterite: "dex", constitution: "con", intelligence: "int", sagesse: "wis", charisme: "cha" };

/**
 * Le texte d'une fiche de convocation, chiffré avec les nombres du maître : « bonus égal à votre modificateur
 * d'attaque des sorts » devient « +5 », « DD égal à votre DD de sauvegarde des sorts » devient « DD 13 », « votre
 * modificateur de Sagesse » devient « 3 ». Un nombre absent laisse la phrase telle quelle.
 */
export function chiffrerLeTexte(texte: string, refs: Readonly<Record<string, number>>): string {
  const n = (cle: string) => refs[cle];
  let t = texte;
  const attaque = n("spell_attack_bonus");
  if (attaque !== undefined) t = t.replace(/(?:un )?bonus égal à votre modificateur d[’']attaque des sorts/gi, `${attaque >= 0 ? "+" : ""}${attaque}`);
  const dd = n("spell_save_dc");
  if (dd !== undefined) t = t.replace(/DD égal à votre DD de sauvegarde des sorts/gi, `DD ${dd}`).replace(/votre DD de sauvegarde des sorts/gi, String(dd));
  t = t.replace(/votre modificateur de (Force|Dextérité|Constitution|Intelligence|Sagesse|Charisme)/gi, (tout, nom: string) => {
    const a = CARAC_FR[plat(nom)];
    const v = a ? n(`ability.${a}`) : undefined;
    return v === undefined ? tout : String(v);
  });
  const pb = n("proficiency");
  if (pb !== undefined) t = t.replace(/votre bonus de maîtrise/gi, String(pb));
  return t;
}

/**
 * La fiche de la bête telle que sa page et le combat la lisent : la CA, les PV et le bonus de maîtrise du profil
 * (calculé des nombres du maître, au moment de l'appel ou d'un combat) ; le lien primordial ajoute ce bonus de
 * maîtrise à chacune de ses sauvegardes.
 */
export function ficheDuCompagnon(stat: StatBlockBlockData, profil: CreatureProfile, primalBond: boolean): StatBlockBlockData {
  const pb = profil.proficiency_bonus ?? stat.proficiency_bonus;
  const mod = (a: Ability) => Math.floor((stat.abilities[a] - 10) / 2);
  return {
    ...stat,
    armor_class: profil.armor_class,
    hit_points: profil.hit_points,
    proficiency_bonus: pb,
    ...(primalBond ? { saving_throws: ABILITIES.map((a) => ({ ability: a, bonus: mod(a) + pb })) } : {}),
  };
}

/** Les compagnons vivants qui suivent ce personnage (sa page entre au combat avec lui). */
export function compagnonQuiSuit(compagnons: Readonly<Record<string, CompagnonDuPj>> | undefined, maitreId: string): string | null {
  const c = compagnons?.[maitreId];
  return c && c.mortA === undefined ? c.entityId : null;
}

/** Les PV avec lesquels il entre au combat : ceux qu'il garde, bornés par son maximum du moment. */
export function pvAuCombat(c: Pick<CompagnonDuPj, "pv">, max: number): number {
  return c.pv === null ? max : Math.max(1, Math.min(max, c.pv));
}

/** V4-197 — les PV d'un compagnon qui entre au combat de la table : ceux gardés du combat d'avant, jamais au-delà du maximum recalculé. */
export function pvGardesDuCompagnon(garde: number | null | undefined, max: number | null): number | null {
  if (max === null || garde === null || garde === undefined) return max;
  return Math.min(garde, max);
}
