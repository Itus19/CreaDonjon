import donnees from "../../../data/srd/armes-et-armures-2024.json";
import { SKILL_ABILITIES, SKILLS, type Ability } from "./abilities";
import type { ArmorTraining } from "../schemas/rule-blocks/featBlocks";
import type { Modifier } from "./sheet";
import type { InventoryBlockData } from "../schemas/blocks/inventory";
import type { WeaponData } from "./srdMapping";
import { normalizeForMatching } from "../linker/normalize";

/**
 * V4-93 — l'emploi des armes et des armures (SRD 5.2.1), en fonctions PURES.
 * Les chiffres sont lus dans `data/srd/armes-et-armures-2024.json`, jamais
 * écrits ici. Tout est dérivé à chaque calcul (règle 16) : la fiche reçoit des
 * modificateurs, le tour solo reçoit un verdict de portée ; rien n'est stocké,
 * sauf les munitions tirées d'un combat, qui sont un fait de jeu (une marque
 * sur la ligne du combat) et non une valeur dérivée.
 */

const M_PAR_PIED = donnees.metresParPied;
const ARMURE = donnees.armure;

export type CategorieDArmure = "light" | "medium" | "heavy";

export interface ArmurePortee {
  categorie: CategorieDArmure;
  forceMinimale?: number;
  desavantageDiscretion?: boolean;
}

/**
 * Ce que l'armure portée fait à la fiche : Force minimale non atteinte
 * (vitesse réduite), désavantage en Discrétion, et sans formation, le
 * désavantage à tout d20 de Force et de Dextérité (tests, sauvegardes,
 * attaques) et l'interdiction de lancer des sorts. Un bouclier sans formation
 * ne donne pas sa CA : la fiche le retire elle-même (`bouclierSansFormation`).
 *
 * `formationsConnues` : faux pour une fiche sans classe (un PNJ allégé) ; un
 * monstre est formé à ce que dit son profil, on ne lui retire donc rien.
 */
export function effetsDeLArmure(p: {
  armure: ArmurePortee | null;
  bouclier: boolean;
  formations: ReadonlySet<ArmorTraining>;
  formationsConnues: boolean;
  force: number;
  label: string;
  source: string;
}): { modificateurs: Modifier[]; sansFormation: boolean; bouclierSansFormation: boolean } {
  const modificateurs: Modifier[] = [];
  const mod = (target: string, op: Modifier["op"], label: string, value?: number): Modifier => ({ target, op, layer: 6, source: p.source, label, ...(value !== undefined ? { value } : {}) });
  const sansFormation = p.armure !== null && p.formationsConnues && !p.formations.has(p.armure.categorie);
  const bouclierSansFormation = p.bouclier && p.formationsConnues && ARMURE.sansFormation.bouclierSansCa && !p.formations.has("shield");
  if (p.armure) {
    if (p.armure.forceMinimale !== undefined && p.force < p.armure.forceMinimale) {
      modificateurs.push(mod("speed", "add", `${p.label} (Force ${p.armure.forceMinimale} requise)`, -ARMURE.forceMinimale.reductionVitesse));
    }
    if (p.armure.desavantageDiscretion) modificateurs.push(mod(`skill.${ARMURE.discretion.competence}`, "disadvantage", p.label));
  }
  if (sansFormation) {
    const label = `${p.label} (sans formation)`;
    const caracs = ARMURE.sansFormation.desavantage as Ability[];
    for (const a of caracs) {
      modificateurs.push(mod(`save.${a}`, "disadvantage", label), mod(`check.${a}`, "disadvantage", label), mod(`attack.weapon.${a}`, "disadvantage", label));
    }
    for (const s of SKILLS) {
      const deja = modificateurs.some((m) => m.target === `skill.${s}`);
      if (caracs.includes(SKILL_ABILITIES[s]) && !deja) modificateurs.push(mod(`skill.${s}`, "disadvantage", label));
    }
  }
  return { modificateurs, sansFormation, bouclierSansFormation };
}

// --- La portée ------------------------------------------------------------

export interface PorteeM {
  normale: number;
  longue: number | null;
}

/** La portée de la fiche (en pieds) en mètres, 1,5 m pour 5 pieds. */
export function porteeEnMetres(r: { normalFt: number; longFt: number | null }): PorteeM {
  const m = (ft: number) => Math.round(ft * M_PAR_PIED * 10) / 10;
  return { normale: m(r.normalFt), longue: r.longFt === null ? null : m(r.longFt) };
}

/**
 * Le verdict de portée d'un tir (arme à distance ou arme lancée) : refusé
 * au-delà de la longue portée, désavantage au-delà de la normale, désavantage
 * quand un ennemi est au contact du tireur. Sous l'eau, au-delà de la portée
 * normale le tir rate d'office, et en deçà il a le désavantage. Distance
 * inconnue (ni plan ni zone) : seul le contact compte, le MJ tranche le reste.
 */
export function porteeDuTir(p: { distanceM: number | null; portee: PorteeM; ennemiAuContact: boolean; sousLEau?: boolean; /** V4-92 : un vent fort souffle (désavantage aux attaques à distance avec une arme). */ ventFort?: boolean }): {
  refus: "hors_de_portee" | null;
  rateDOffice: boolean;
  desavantages: string[];
} {
  const eps = 1e-6;
  const d = p.distanceM;
  const longue = p.portee.longue ?? p.portee.normale;
  if (d !== null && d > longue + eps) return { refus: "hors_de_portee", rateDOffice: false, desavantages: [] };
  if (p.sousLEau && d !== null && d > p.portee.normale + eps) return { refus: null, rateDOffice: true, desavantages: [] };
  const desavantages: string[] = [];
  if (d !== null && d > p.portee.normale + eps) desavantages.push("longue portée");
  if (p.ennemiAuContact) desavantages.push("un ennemi au contact");
  if (p.sousLEau) desavantages.push("sous l'eau");
  if (p.ventFort) desavantages.push("vent fort");
  return { refus: null, rateDOffice: false, desavantages };
}

/**
 * V4-189 (esquisse A de l'auteur) — le tir à la table, sur le plan : une arme à distance tire ; une arme de Lancer
 * visant plus loin que son allonge est lancée. Rend la portée et son verdict (`porteeDuTir`), ou `null` : un coup
 * au contact, rien ne change. Partagé par l'outil de dés (ce qu'il montre avant le dé) et le serveur (qui tranche).
 */
export type TirALaTable = { lancee: boolean; portee: PorteeM | null; verdict: ReturnType<typeof porteeDuTir> };

export function tirALaTable(p: { arme: Pick<WeaponData, "isRanged" | "properties" | "range">; distanceM: number | null; ennemiAuContact: boolean; ventFort?: boolean }): TirALaTable | null {
  const lancee = !p.arme.isRanged && p.arme.properties.includes("thrown") && p.distanceM !== null && p.distanceM > allongeEnMetres(p.arme.properties) + 1e-6;
  if (!p.arme.isRanged && !lancee) return null;
  const portee = p.arme.range ? porteeEnMetres(p.arme.range) : null;
  const verdict = portee
    ? porteeDuTir({ distanceM: p.distanceM, portee, ennemiAuContact: p.ennemiAuContact, ...(p.ventFort ? { ventFort: true } : {}) })
    : { refus: null, rateDOffice: false, desavantages: [...(p.ennemiAuContact ? ["un ennemi au contact"] : []), ...(p.ventFort ? ["vent fort"] : [])] };
  return { lancee, portee, verdict };
}

/** « Je lance ma dague », « je jette mon javelot » : une arme de corps à corps qu'on lance (propriété Lancer). Lexique fermé. */
export function tirLanceDemande(texte: string): boolean {
  return /\b(lance|lancer|jette|jeter|projette|balance)\b/i.test(texte);
}

// --- Les munitions --------------------------------------------------------

/** Après le combat, la moitié des munitions tirées se retrouve (arrondi en dessous). */
export function munitionsRecuperees(tirees: number): number {
  return Math.floor(Math.max(0, tirees) * donnees.munitions.fractionRecuperee);
}

/**
 * La munition qu'une arme de propriété Munitions tire : celle que dit sa
 * fiche (une arme maison), sinon celle du SRD pour cette arme, sinon aucune
 * (on ne devine pas : l'arme tire sans compter).
 */
export function cleDeMunition(cleArme: string, proprietes: readonly string[], deLaFiche: string | undefined): string | null {
  if (!proprietes.includes("ammunition")) return null;
  if (deLaFiche) return deLaFiche;
  return (donnees.munitions.parArme as Record<string, string>)[cleArme] ?? null;
}

// --- Propriétés ------------------------------------------------------------

/**
 * Arme lourde : désavantage au corps à corps sous 13 en Force, à distance sous
 * 13 en Dextérité. La fiche pose le désavantage sur ces propriétés de jet,
 * que `weaponRollProperties` ajoute à l'arme (`when.wielding`).
 */
export function proprietesDeJetLourdes(w: { properties: readonly string[]; isRanged: boolean }): string[] {
  if (!w.properties.includes("heavy")) return [];
  return [w.isRanged ? "heavy-ranged" : "heavy-melee"];
}

/** Les seuils de l'arme lourde (13 en Force, 13 en Dextérité). */
export const SEUILS_ARME_LOURDE = { force: donnees.lourde.forceMin, dexterite: donnees.lourde.dexMin } as const;

/** Allonge : 1,5 m, et 1,5 m de plus avec une arme qui a la propriété Allonge. */
export function allongeEnMetres(proprietes: readonly string[]): number {
  const pieds = donnees.allonge.contactPieds + (proprietes.includes("reach") ? donnees.allonge.enPlusPieds : 0);
  return pieds * M_PAR_PIED;
}

/** L'arme improvisée : 1d4, sans maîtrise, lancée à 6 m (18 m en longue portée). */
export const ARME_IMPROVISEE = {
  des: donnees.improvisee.des,
  maitrise: donnees.improvisee.maitrise,
  portee: porteeEnMetres({ normalFt: donnees.improvisee.portee.normale, longFt: donnees.improvisee.portee.longue }),
} as const;

/**
 * V4-189 — l'allonge du personnage pour l'attaque d'opportunité qu'il porte : la plus grande de ses armes de corps à
 * corps tenues (Allonge : 3 m), 1,5 m les mains vides ou avec seulement une arme à distance.
 */
export function allongeDesArmesTenues(armes: readonly Pick<WeaponData, "properties" | "isRanged">[], /** V4-197 (`reach.unarmed`) : l'allonge en plus à mains nues. */ mainsNuesM = 0): number {
  return Math.max(allongeEnMetres([]) + mainsNuesM, ...armes.filter((a) => !a.isRanged).map((a) => allongeEnMetres(a.properties)));
}

/** V4-189 — les armes du sac que le personnage tient en main (équipées, dont la fiche résout). */
export function armesEnMain(p: { inventoryData?: InventoryBlockData | null; weaponByKey?: Readonly<Record<string, WeaponData | null>> }): WeaponData[] {
  return (p.inventoryData?.items ?? []).flatMap((i) => {
    if (!i.equipped || !("ref" in i) || i.ref.kind !== "rule") return [];
    const w = p.weaponByKey?.[i.ref.key];
    return w ? [w] : [];
  });
}

/** V4-189 — la propriété que porte une arme improvisée : sans maîtrise (le bonus de maîtrise ne s'ajoute pas). */
export const PROPRIETE_IMPROVISEE = "improvised";

/** V4-189 — l'action « Arme improvisée » du tour solo (« je lui fracasse une chaise ») ; aucun objet du sac ne la porte. */
export const IMPROVISED_ACTION_ID = "improvised";

/** V4-189 — une arme à distance qui frappe au contact : `improvised:<objet du sac>`. */
export const PREFIXE_IMPROVISEE = "improvised:";

/** Les mots d'une chose qu'on empoigne pour frapper, tels que la phrase les écrit (sans accents). */
export const TERMES_IMPROVISES_FR: readonly string[] = donnees.improvisee.termes;

/**
 * V4-189 — l'arme improvisée : 1d4 contondant, sans maîtrise, et elle se lance (6 m, 18 m en longue portée).
 * SRD 5.2.1 : une arme à distance qui frappe au contact, ou lancée sans la propriété Lancer, fait de même.
 */
export function armeImprovisee(): WeaponData {
  return {
    damageDice: donnees.improvisee.des,
    damageType: "bludgeoning",
    versatileDamageDice: null,
    properties: [PROPRIETE_IMPROVISEE, "thrown"],
    isRanged: false,
    masteryKey: null,
    range: { normalFt: donnees.improvisee.portee.normale, longFt: donnees.improvisee.portee.longue },
  };
}

/** Le bonus de maîtrise compte-t-il à l'attaque de cette arme ? Non pour une arme improvisée. */
export function maitriseDeLArme(w: Pick<WeaponData, "properties">): boolean {
  return !w.properties.includes(PROPRIETE_IMPROVISEE) || donnees.improvisee.maitrise;
}

const motsDe = (texte: string): string[] => normalizeForMatching(texte).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * V4-189 — une arme à distance sans Lancer, avec laquelle la phrase frappe (« je le cogne avec mon arc ») : un verbe
 * de coup, aucun verbe de tir. Elle devient une arme improvisée.
 */
export function coupAuContactDemande(texte: string): boolean {
  const mots = new Set(motsDe(texte));
  const tir = ["tire", "tirer", "decoche", "decocher", "vise", "viser", "lance", "lancer"].some((m) => mots.has(m));
  return !tir && donnees.improvisee.verbesAuContact.some((m) => mots.has(m));
}

/** La chose qu'on empoigne, nommée par la phrase (« chaise »), ou `null`. */
export function armeImproviseeNommee(texte: string): string | null {
  const net = ` ${motsDe(texte).join(" ")} `;
  return TERMES_IMPROVISES_FR.find((t) => net.includes(` ${t} `)) ?? null;
}

// --- L'armure de mithral ------------------------------------------------------

/**
 * V4-189 (SRD 5.2.1, « Armure de mithral ») — la version en mithral d'une armure n'a ni Force minimale ni désavantage
 * en Discrétion. `cles` : la fiche magique posée sur la base, et celle de l'armure.
 */
export function armureSansGeneDuMithral<A extends { strengthMinimum?: number; stealthDisadvantage?: boolean }>(armure: A, cles: readonly (string | null | undefined)[]): A {
  if (!cles.some((c) => c && normalizeForMatching(c).includes(donnees.mithral.motDeCle))) return armure;
  const sans = { ...armure };
  delete sans.strengthMinimum;
  delete sans.stealthDisadvantage;
  return sans;
}

// --- Assommer ----------------------------------------------------------------

/** « Je l'assomme », « sans le tuer » : le coup de corps à corps qui mettrait à 0 PV laisse la cible à 1 PV, Inconsciente. */
export function assommeDemande(texte: string): boolean {
  return /\bassomm|\bsans (le |la |les )?tuer\b|\bk\.?o\.?\b/i.test(texte);
}

/** Les PV et l'état laissés à la cible assommée. */
export const ASSOMMER = { pv: donnees.assommer.pv, etat: donnees.assommer.etat } as const;

/** V4-189 — la marque posée avec l'état : cet Inconscient-là est assommé (à 1 PV), pas tombé à 0. */
export const MARQUE_ASSOMME = donnees.assommer.marque;

/**
 * V4-189 — l'assommé se réveille dès qu'il regagne des PV, ou après un repos court : ses états sans l'Inconscient ni
 * la marque. `null` : il n'était pas assommé, rien ne change.
 */
export function reveilDeLAssomme(conditions: readonly string[]): string[] | null {
  if (!conditions.includes(MARQUE_ASSOMME)) return null;
  return conditions.filter((c) => c !== MARQUE_ASSOMME && c !== ASSOMMER.etat);
}

// --- Sous l'eau ------------------------------------------------------------

/** Au corps à corps sous l'eau, sans vitesse de nage, désavantage, sauf avec des dégâts perforants. */
export function desavantageSousLEau(p: { vitesseDeNage: number; typeDeDegats: string | null }): boolean {
  if (p.vitesseDeNage > 0) return false;
  return !(p.typeDeDegats !== null && donnees.sousLEau.corpsACorpsSansDesavantage.includes(p.typeDeDegats));
}

/** Sous l'eau, tout a la résistance à ce type de dégâts. */
export const RESISTANCE_SOUS_L_EAU = donnees.sousLEau.resistance;

// --- Briser un objet ---------------------------------------------------------

export type TailleDObjet = "tiny" | "small" | "medium" | "large";

/**
 * Le profil d'un objet qu'on brise : la même forme que les pans de mur
 * (V4-179 : CA, PV, immunités, vulnérabilités), plus un seuil de dégâts.
 * CA selon la matière, PV selon la taille et la solidité (valeur fixe du
 * SRD) ; immunisé au poison et au psychique. Matière inconnue : `null`.
 */
export interface ProfilDObjet {
  ac: number;
  hp: number;
  immune: string[];
  vulnerable: string[];
  seuil: number | null;
}

export function profilDObjet(p: { matiere: string; taille: TailleDObjet; solidite: "fragile" | "resilient"; seuil?: number }): ProfilDObjet | null {
  const ac = (donnees.objets.ca as Record<string, number>)[p.matiere];
  if (ac === undefined) return null;
  return {
    ac,
    hp: donnees.objets.pv[p.taille][p.solidite],
    immune: [...donnees.objets.immunites],
    vulnerable: [...((donnees.objets.vulnerabilites as Record<string, string[]>)[p.matiere] ?? [])],
    seuil: p.seuil ?? null,
  };
}

/** Les dégâts qu'un objet subit vraiment d'un coup : sous son seuil, rien ; immunité, rien ; vulnérabilité, le double. */
export function degatsSurLObjet(o: ProfilDObjet, type: string | undefined, montant: number): number {
  if (o.seuil !== null && montant < o.seuil) return 0;
  if (type && o.immune.includes(type)) return 0;
  return type && o.vulnerable.includes(type) ? montant * 2 : montant;
}

/** Frapper l'objet : ses dégâts déjà subis montent ; il cède à 0 PV. */
export function frapperUnObjet(o: ProfilDObjet, dejaSubis: number, coup: readonly { type?: string; montant: number }[]): { subis: number; degats: number; restants: number; cede: boolean } {
  // Le seuil se compare au coup entier (« une seule attaque ou un seul effet »), pas à chacun de ses types.
  const brut = coup.reduce((s, d) => s + d.montant, 0);
  const sansSeuil = { ...o, seuil: null };
  const total = o.seuil !== null && brut < o.seuil ? 0 : coup.reduce((s, d) => s + degatsSurLObjet(sansSeuil, d.type, d.montant), 0);
  const degats = Math.min(o.hp, dejaSubis + total);
  return { subis: degats - dejaSubis, degats, restants: o.hp - degats, cede: degats >= o.hp };
}

/** Une munition tirée pendant le combat : la ligne du sac d'où elle vient, la clé de sa fiche, le nombre. */
export interface MunitionsTirees {
  cle: string;
  nombre: number;
}

/**
 * V4-189 — à la table, les munitions tirées se comptent sur la ligne d'initiative du tireur (ses usages, clé
 * `munitions:<ligne du sac>:<clé de la fiche>`) : le combat de la table ne vit pas dans une scène. Ces clés ne
 * nomment aucune action de monstre, l'écran ne les montre pas.
 */
export const PREFIXE_MUNITIONS_TIREES = "munitions:";

/** Les usages de la ligne, une munition de plus tirée de cette ligne du sac. */
export function avecUneMunitionTiree(usages: unknown, ligne: string, cle: string): Record<string, number> {
  const lus = usagesNumeriques(usages);
  const k = `${PREFIXE_MUNITIONS_TIREES}${ligne}:${cle}`;
  return { ...lus, [k]: (lus[k] ?? 0) + 1 };
}

/** Les munitions tirées que les usages d'une ligne retiennent, par ligne du sac (la forme de `rendreLesMunitions`). */
export function munitionsTireesDesUsages(usages: unknown): Record<string, MunitionsTirees> {
  const sortie: Record<string, MunitionsTirees> = {};
  for (const [k, n] of Object.entries(usagesNumeriques(usages))) {
    if (!k.startsWith(PREFIXE_MUNITIONS_TIREES) || n < 1) continue;
    const reste = k.slice(PREFIXE_MUNITIONS_TIREES.length);
    const i = reste.indexOf(":");
    if (i <= 0 || i === reste.length - 1) continue;
    sortie[reste.slice(0, i)] = { cle: reste.slice(i + 1), nombre: Math.floor(n) };
  }
  return sortie;
}

/** Les usages de la ligne, sans les munitions tirées (rendues à la fin du combat). */
export function sansMunitionsTirees(usages: unknown): Record<string, number> {
  return Object.fromEntries(Object.entries(usagesNumeriques(usages)).filter(([k]) => !k.startsWith(PREFIXE_MUNITIONS_TIREES)));
}

function usagesNumeriques(usages: unknown): Record<string, number> {
  if (!usages || typeof usages !== "object" || Array.isArray(usages)) return {};
  return Object.fromEntries(Object.entries(usages as Record<string, unknown>).flatMap(([k, v]) => (typeof v === "number" && Number.isFinite(v) ? [[k, v] as const] : [])));
}

/**
 * Retire une munition de la ligne du sac : `null` si la ligne n'est plus là
 * ou vide (le tir est refusé avant, ce cas ne se voit qu'en course). La ligne
 * vidée quitte le sac, comme une composante consumée.
 */
export function retirerUneMunition(inv: InventoryBlockData, ligne: string): InventoryBlockData | null {
  const l = inv.items.find((i) => i.id === ligne);
  if (!l || l.qty < 1) return null;
  const reste = l.qty - 1;
  return { ...inv, items: reste > 0 ? inv.items.map((i) => (i.id === ligne ? { ...i, qty: reste } : i)) : inv.items.filter((i) => i.id !== ligne) };
}

/**
 * Après le combat, la moitié de chaque munition tirée revient au sac : sur sa
 * ligne si elle y est encore, sinon une ligne neuve de la même fiche (le
 * carquois vidé). Rend le sac et ce qui est revenu, par clé.
 */
export function rendreLesMunitions(inv: InventoryBlockData, tirees: Readonly<Record<string, MunitionsTirees>>, nouvelId: () => string): { inventaire: InventoryBlockData; rendues: { cle: string; tirees: number; rendues: number }[] } {
  let items = inv.items;
  const rendues: { cle: string; tirees: number; rendues: number }[] = [];
  for (const [ligne, t] of Object.entries(tirees)) {
    const n = munitionsRecuperees(t.nombre);
    rendues.push({ cle: t.cle, tirees: t.nombre, rendues: n });
    if (n === 0) continue;
    const memeLigne = items.find((i) => i.id === ligne);
    const memeCle = memeLigne ?? items.find((i) => "ref" in i && i.ref.kind === "rule" && i.ref.key === t.cle && !i.magic);
    items = memeCle ? items.map((i) => (i.id === memeCle.id ? { ...i, qty: i.qty + n } : i)) : [...items, { id: nouvelId(), qty: n, ref: { kind: "rule", key: t.cle } }];
  }
  return { inventaire: { ...inv, items }, rendues };
}

/** Le don qui fait ignorer la propriété Chargement (Expert en arbalète, Manuel des joueurs 2024). */
export const IGNORE_CHARGEMENT = "crossbow-expert";

/**
 * Chargement : une seule munition par action, quel que soit le nombre
 * d'attaques (Attaque supplémentaire) ; un don peut l'ignorer.
 */
export function attaquesSelonChargement(attaques: number, proprietes: readonly string[] | undefined, ignore: boolean): number {
  return proprietes?.includes("loading") && !ignore ? Math.min(1, attaques) : attaques;
}

/**
 * V4-184 — un objet de métal (Antennes de l'oxydeur), d'après la clé de sa règle : l'armure et sa CA de base, ou
 * l'arme. `null` : un objet qui n'est pas de métal, ou inconnu (un objet magique a sa propre clé et n'y figure pas).
 */
export function objetDeMetal(cle: string): { genre: "armure"; base: number } | { genre: "arme" } | null {
  const base = (donnees.enMetal.armures as Record<string, number>)[cle];
  if (base !== undefined) return { genre: "armure", base };
  return donnees.enMetal.armes.includes(cle) ? { genre: "arme" } : null;
}

/** V4-184 — la rouille d'une arme : −n à ses jets d'attaque, « avec cette arme » seulement (ne la rend pas magique). */
export function modificateurDeRouille(corrosion: number, source: string, label: string): Modifier {
  return { target: "attack.weapon", op: "add", value: -corrosion, layer: 6, source, label: `${label} (rouillée)`, when: { this_item: true } };
}

// --- L'arme lancée ------------------------------------------------------------

/**
 * V4-189 — une arme lancée quitte la main : la ligne du sac n'est plus équipée (un seul exemplaire), ou, d'une pile
 * (cinq dagues), un exemplaire passe sur une ligne neuve non équipée, le reste en main. Rend le sac et la ligne qui
 * est maintenant au sol ; `null` : la ligne n'est plus là.
 */
export function lancerUnExemplaire(inv: InventoryBlockData, ligne: string, nouvelId: () => string): { inventaire: InventoryBlockData; auSol: string } | null {
  const l = inv.items.find((i) => i.id === ligne);
  if (!l || l.qty < 1) return null;
  if (l.qty === 1) return { inventaire: { ...inv, items: inv.items.map((i) => (i.id === ligne ? { ...i, equipped: false } : i)) }, auSol: ligne };
  const id = nouvelId();
  const lancee = { ...l, id, qty: 1, equipped: false };
  return { inventaire: { ...inv, items: [...inv.items.map((i) => (i.id === ligne ? { ...i, qty: i.qty - 1 } : i)), lancee] }, auSol: id };
}
