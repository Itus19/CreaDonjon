import type { NpcAttack } from "@/src/core/rules/npcRolls";
import type { CreatureSpeeds } from "@/src/core/rules/vitessesCreature";

/**
 * V4-138 — le Pacte de la chaîne et du grimoire au combat : ce qui passe par
 * un autre que l'occultiste (son familier, ses alliés). Noyau pur : la phrase
 * du solo, le paiement de l'attaque du familier, l'attaque renforcée par
 * l'Engagement du maître des chaînes, la page des noms du Présent des sauveurs.
 */

/** Les clés des règles (aptitudes et manifestations occultes, `invocations-2024.json`). */
export const PACTE_DE_LA_CHAINE = "pact-of-the-chain";
/** L'activation qui dit le pacte sur la fiche (`playable-2024.json`) : cachée des cartes, le moteur la joue. */
export const ACTIVATION_ATTAQUE_DU_FAMILIER = "pact-familiar-attack";
export const ENGAGEMENT_DU_MAITRE = "eldritch-invocation-investment-of-the-chain-master";
export const PRESENT_DES_SAUVEURS = "eldritch-invocation-gift-of-the-protectors";
export const PERCEPTION_TRANSFEREE = "eldritch-invocation-gaze-of-two-minds";
/** La règle qui convoque le familier (V4-122) : la ligne de combat qu'elle pose porte cette source. */
export const APPEL_DE_FAMILIER = "find-familiar";

/** Le choix de la fiche qui garde la page des noms (ids d'entités), comme les formes connues du druide. */
export const CHOIX_PAGE_DES_NOMS = "warlock-gift-of-the-protectors-names";
/** La ressource « une fois par repos long » du Présent : comptée sur la fiche de l'occultiste. */
export const RESSOURCE_DU_PRESENT = "gift-of-the-protectors";

/** V4-197 : `force`, les dégâts de force que la Coordination facilitée permet au compagnon primitif. */
export type TypeInvesti = "radiant" | "necrotic" | "force";
export type PaiementDuFamilier = "attaque" | "bonus";

const sansAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Qui paie l'attaque du familier : une attaque cédée de l'action Attaque de
 * l'occultiste (avec la Réaction du familier), ou son action Bonus avec
 * l'Engagement. `demande` : ce que la phrase ou la pastille a choisi ; absent,
 * l'attaque cédée d'abord, l'action Bonus si plus aucune attaque ne reste.
 */
export function paiementDuFamilier(p: {
  pacte: boolean;
  engagement: boolean;
  demande?: PaiementDuFamilier | null;
  /** Il reste une attaque à l'action Attaque de ce tour (ou l'action est encore libre). */
  attaqueLibre: boolean;
  bonusLibre: boolean;
  /** La Réaction du familier est libre ce round. */
  reactionDuFamilier: boolean;
}): { ok: true; paiement: PaiementDuFamilier } | { ok: false; raison: "sans_pacte" | "sans_engagement" | "sans_attaque" | "sans_bonus" | "sans_reaction" } {
  if (!p.pacte) return { ok: false, raison: "sans_pacte" };
  const parBonus = (): ReturnType<typeof paiementDuFamilier> =>
    !p.engagement ? { ok: false, raison: "sans_engagement" } : p.bonusLibre ? { ok: true, paiement: "bonus" } : { ok: false, raison: "sans_bonus" };
  const parAttaque = (): ReturnType<typeof paiementDuFamilier> =>
    !p.attaqueLibre ? { ok: false, raison: "sans_attaque" } : p.reactionDuFamilier ? { ok: true, paiement: "attaque" } : { ok: false, raison: "sans_reaction" };
  if (p.demande === "bonus") return parBonus();
  if (p.demande === "attaque") return parAttaque();
  const a = parAttaque();
  if (a.ok || !p.engagement) return a;
  const b = parBonus();
  return b.ok ? b : a;
}

const PHYSIQUES = new Set(["bludgeoning", "piercing", "slashing"]);

/**
 * L'attaque du familier sous l'Engagement : les dégâts contondants, perforants
 * ou tranchants deviennent radiants ou nécrotiques (au choix, `type` absent :
 * inchangés), et ses sauvegardes prennent le DD des sorts de l'occultiste.
 */
export function attaqueInvestie(attaque: NpcAttack, p: { type: TypeInvesti | null; dd: number | null }): NpcAttack {
  const damage = p.type ? attaque.damage.map((d) => (PHYSIQUES.has(d.type.toLowerCase()) ? { ...d, type: p.type! } : d)) : attaque.damage;
  const onHit = p.dd !== null && attaque.onHit ? attaque.onHit.map((n) => avecLeDd(n, p.dd!)) : attaque.onHit;
  return { ...attaque, damage, ...(onHit ? { onHit } : {}) };
}

function avecLeDd<T>(n: T, dd: number): T {
  if (n === null || typeof n !== "object") return n;
  const o = n as Record<string, unknown>;
  if (o.action === "saving_throw") return { ...o, dc: { op: "num", value: dd } } as T;
  return n;
}

/**
 * Le sort de la phrase part-il de la créature liée par la Perception
 * transférée ? « … depuis Grisaille », « par les yeux de ma chouette », « à
 * travers ses sens ». Lexique fermé (ADR 0145) ; `lie` : le nom de la créature.
 */
export function lancerDepuisDemande(texte: string, lie: string): boolean {
  const t = sansAccents(texte);
  if (/\b(?:par|a travers) (?:les|ses) (?:yeux|sens|oreilles)\b/.test(t)) return true;
  const mot = sansAccents(lie).split(/\s+/).find((m) => m.length >= 3);
  return mot !== undefined && new RegExp(`\\bdepuis (?:l'|le |la |les )?${mot.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(t);
}

/** Engagement du maître des chaînes : la Vitesse de vol ou de nage (12 m) donnée au familier. */
export const VITESSE_INVESTIE_M = 12;

/**
 * Le mode que l'Engagement donne au familier, au choix de l'occultiste : le
 * moteur prend le plus utile, le vol, ou la nage si la forme vole déjà à 12 m
 * au moins. `null` : la forme vole et nage déjà aussi vite.
 */
export function vitesseInvestie(vitesses: CreatureSpeeds): { mode: "fly" | "swim"; metres: number } | null {
  const vol = vitesses.fly?.value ?? 0;
  const nage = vitesses.swim?.value ?? 0;
  if (vol < VITESSE_INVESTIE_M) return { mode: "fly", metres: VITESSE_INVESTIE_M };
  if (nage < VITESSE_INVESTIE_M) return { mode: "swim", metres: VITESSE_INVESTIE_M };
  return null;
}

/**
 * La vitesse du familier sur le plan en solo : la meilleure de ses vitesses
 * (marche, vol, nage), le vol ou la nage de l'Engagement compris. À égalité,
 * la marche d'abord. Le plan ne sépare pas encore l'air et l'eau du sol.
 */
export function vitesseDuFamilier(vitesses: CreatureSpeeds, engagement: boolean): { metres: number; mode: "walk" | "fly" | "swim" } {
  const plus = engagement ? vitesseInvestie(vitesses) : null;
  const avec: CreatureSpeeds = plus ? { ...vitesses, [plus.mode]: { value: plus.metres, unit: "m" } } : vitesses;
  let best: { metres: number; mode: "walk" | "fly" | "swim" } = { metres: avec.walk?.value ?? 0, mode: "walk" };
  for (const mode of ["fly", "swim"] as const) {
    const v = avec[mode]?.value ?? 0;
    if (v > best.metres) best = { metres: v, mode };
  }
  return best;
}

/** Le type de dégâts que la phrase donne à l'attaque du familier : « radiants », « nécrotiques ». */
export function typeInvestiDemande(texte: string): TypeInvesti | null {
  const t = sansAccents(texte);
  if (/radiant/.test(t)) return "radiant";
  if (/necrotique|necrotic/.test(t)) return "necrotic";
  return null;
}

/**
 * La phrase demande-t-elle l'attaque du familier ? « Mon familier attaque le
 * garde », « Grisaille mord le bandit en action bonus ». Lexique fermé, aucun
 * modèle (ADR 0145). `noms` : les mots qui désignent le familier (son nom).
 */
export function attaqueDuFamilierDemandee(texte: string, noms: readonly string[]): { paiement: PaiementDuFamilier | null; type: TypeInvesti | null } | null {
  const t = sansAccents(texte);
  const qui = ["familier", ...noms.map(sansAccents).filter((n) => n.length >= 3)].map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  if (!new RegExp(`\\b(?:${qui})\\b`).test(t)) return null;
  if (!/\b(attaque|attaquer|mord|mordre|frappe|frapper|pique|piquer|griffe|griffer|lacere|fonce)\b/.test(t)) return null;
  const paiement: PaiementDuFamilier | null = /action bonus|attaque rapide/.test(t) ? "bonus" : /a ma place|au lieu de|je cede|cede une attaque|renonce/.test(t) ? "attaque" : null;
  return { paiement, type: typeInvestiDemande(texte) };
}

/** Les places de la page des noms : le modificateur de Charisme, une au moins. */
export function placesDeLaPage(modCha: number): number {
  return Math.max(1, modCha);
}

/** Inscrire un nom : refusé s'il y est déjà ou si la page est pleine. */
export function inscrireSurLaPage(page: readonly string[], id: string, places: number): { ok: true; page: string[] } | { ok: false; raison: "deja_inscrit" | "page_pleine" } {
  if (page.includes(id)) return { ok: false, raison: "deja_inscrit" };
  if (page.length >= places) return { ok: false, raison: "page_pleine" };
  return { ok: true, page: [...page, id] };
}

/** La page lue dans les choix de la fiche (des ids d'entités ; le reste est ignoré). */
export function pageDesNoms(choices: Readonly<Record<string, unknown>>): string[] {
  const v = choices[CHOIX_PAGE_DES_NOMS];
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

/** La phrase de la Perception transférée : « je regarde par les yeux de mon familier », « je perçois par les sens de Brann ». */
export function perceptionDemandee(texte: string): boolean {
  const t = sansAccents(texte);
  return /\b(par (les|ses) (yeux|sens|oreilles)|a travers (les|ses) (yeux|sens)|perception transferee)\b/.test(t);
}

/** La phrase d'un refus de paiement, pour le journal ou le récit. */
export function refusDuFamilier(raison: string, nom: string, familier: string): string {
  if (raison === "sans_engagement") return `${nom} ne peut ordonner l'attaque de son familier par une action Bonus qu'avec l'Engagement du maître des chaînes.`;
  if (raison === "sans_bonus") return `${nom} n'a plus d'action Bonus ce tour pour faire attaquer son familier.`;
  if (raison === "sans_attaque") return `${nom} n'a plus d'attaque à céder à son familier ce tour.`;
  if (raison === "sans_reaction") return `${familier} a déjà utilisé sa Réaction ce round : il ne peut pas attaquer.`;
  if (raison === "sans_pacte") return `${familier} est un familier : il ne peut pas attaquer (seul le Pacte de la chaîne de ${nom} le permet).`;
  return `${familier} ne peut pas attaquer.`;
}

/**
 * La phrase de la page des noms : « j'inscris le nom de Brann dans mon grimoire »,
 * « Brann écrit son nom sur la page », « j'efface le nom d'Ilyse ». `noms` :
 * les créatures qu'on peut nommer (id, nom) ; `soi` : l'occultiste lui-même
 * (« j'écris mon nom »). `null` : pas une phrase de la page.
 */
export function gesteDeLaPage(texte: string, noms: readonly { id: string; name: string }[], soi: string): { geste: "inscrire" | "effacer"; id: string } | null {
  const t = sansAccents(texte);
  if (!/\b(nom|noms)\b/.test(t) || !/(page|grimoire|codex|livre)/.test(t)) return null;
  const geste = /effac/.test(t) ? "effacer" : /(inscri|ecri)/.test(t) ? "inscrire" : null;
  if (!geste) return null;
  const nomme = noms.find((n) => n.id !== soi && n.name.split(/[\s'’\-,]+/).some((m) => m.length >= 3 && new RegExp(`\\b${sansAccents(m).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(t)));
  if (nomme) return { geste, id: nomme.id };
  return /\b(mon nom|mon propre nom)\b/.test(t) ? { geste, id: soi } : null;
}

/** L'effet que la Perception transférée pose sur la créature touchée (source : l'occultiste). */
export const EFFET_PERCEPTION = "gaze-of-two-minds";
/** La distance au plus entre l'occultiste et la créature liée pour lancer depuis son espace. */
export const PORTEE_DE_LA_PERCEPTION_M = 18;

/**
 * Peut-on lancer depuis l'espace de cette créature ? Elle porte la Perception
 * transférée de l'occultiste, et 18 m ou moins les séparent (sans position
 * connue, la distance ne se lit pas : on ne refuse pas, le MJ tranche).
 */
export function lancerDepuis(p: {
  effets: readonly { ruleKey?: string; effectId: string; bearer: string; source: string }[];
  porteur: string;
  lanceur: string;
  distanceM: number | null;
}): { ok: true } | { ok: false; raison: "sans_lien" | "trop_loin" } {
  const lie = p.effets.some((e) => e.ruleKey === PERCEPTION_TRANSFEREE && e.effectId === EFFET_PERCEPTION && e.bearer === p.porteur && e.source === p.lanceur);
  if (!lie) return { ok: false, raison: "sans_lien" };
  if (p.distanceM !== null && p.distanceM > PORTEE_DE_LA_PERCEPTION_M + 1e-9) return { ok: false, raison: "trop_loin" };
  return { ok: true };
}
