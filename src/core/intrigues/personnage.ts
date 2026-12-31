import { deriveSeed } from "../worldgen/seed";
import type { DeedGravity, DeedKind } from "../reputation/natures";
import type { Deformation } from "../reputation/rumeur";
import { SERVICES_SRD, type PalierDeVie, type TablesDeServices } from "../rules/servicesSrd";
import type { CastPool } from "./casting";
import type { PisteDeRecherche } from "./germination";
import type { IntrigueState } from "./progress";
import type { IntrigueTemplate } from "./template";
import { wrongId, type Wrong, type WrongGravity, type WrongKind, type WrongsBlockData } from "./wrongs";

/**
 * V4-237 (specs/intrigues.md §15, ADR 0184) — Le personnage joué à l'origine
 * d'une intrigue, malgré lui.
 *
 * Ses actes écrivent des torts, toujours d'après un fait du moteur (un haut
 * fait, `pc_deeds`), jamais d'après le récit (règle 9, ADR 0148). Le tort
 * entre ensuite dans la mémoire de la ville comme n'importe quel autre : ses
 * porteurs répondent (V4-236), et la suite prend le personnage pour cible
 * sans lire la destinée, parce qu'une conséquence n'est pas une destinée
 * (§15.2 ; `castIntrigue` ne filtre pas un rôle posé par `fixed`).
 *
 * Module PUR.
 */

// ——— Un haut fait écrit un tort (§15.1) ———

/**
 * La nature du tort qu'écrit un haut fait. Les natures favorables (sauvetage,
 * charité…) n'en écrivent pas, ni la menace, ni la profanation (elle n'a pas
 * de victime à fiche), ni le monstre abattu. `victoire` (il se défendait)
 * écrit une mort comme un meurtre : les proches pleurent aussi un agresseur.
 */
export const NATURE_DU_TORT: Readonly<Partial<Record<DeedKind, WrongKind>>> = {
  meurtre: "death",
  victoire: "death",
  agression: "injury",
  vol: "theft",
  escroquerie: "theft",
  trahison: "betrayal",
  humiliation: "humiliation",
};

/** Ce que le tort lit d'un haut fait (une ligne de `pc_deeds`). */
export interface HautFaitDuTort {
  id: string;
  kind: DeedKind;
  gravity: DeedGravity;
  victimId: string | null;
  /** Les témoins à fiche (la victime comprise quand elle voyait encore). */
  witnessIds: readonly string[];
  /** Les figurants sans fiche qui ont vu. */
  anonymousWitnesses: number;
  /** Les témoins savaient-ils le nom du personnage ? */
  named: boolean;
  /** Faux pour une rumeur inventée : elle n'écrit pas de tort (elle peut désigner le personnage à tort, `pisteDuTort`). */
  isTrue: boolean;
}

/** La victime sait qui l'a frappée, battue, humiliée ou trahie ; volée, elle ne sait pas qui (§12.2). */
const LA_VICTIME_SAIT: ReadonlySet<WrongKind> = new Set(["injury", "humiliation", "betrayal"]);

export interface ContexteDuTort {
  semaine: number;
  /** La ville de la victime : c'est sa page qui porte le bloc `wrongs`. */
  siteId: string;
  pcId: string;
  /** Les PNJ qui connaissaient déjà le personnage (son nom, son visage) : ils savent qui a fait le coup. */
  connaissentLePersonnage?: ReadonlySet<string>;
  /** Le tort auquel l'acte répond (le personnage tue le vengeur, `tortAuquelIlRepond`) : il fait la chaîne. */
  repondA?: Pick<Wrong, "id" | "rank"> | null;
  /** Un indice a été laissé sur place. */
  indice?: boolean;
}

const GRAVITE: Readonly<Record<Exclude<DeedGravity, "mineur">, WrongGravity>> = { notable: "notable", marquant: "marquant", legendaire: "legendaire" };

/**
 * Le tort qu'écrit un haut fait du personnage, ou `null` : un fait faux, sans
 * victime à fiche, mineur, ou d'une nature qui n'en écrit pas.
 *
 * `knownBy` : les témoins à fiche, si le nom du personnage a été dit
 * (`named`) ou s'ils le connaissaient déjà ; la victime vivante qui voyait,
 * aux mêmes conditions, et toujours la personne trahie (elle sait qui l'a
 * trahie). Les autres qui ont vu (témoins sans nom, figurants) vont dans
 * `seenBy` : ils aident la recherche sans savoir qui chercher.
 */
export function tortDuHautFait(fait: HautFaitDuTort, ctx: ContexteDuTort): Wrong | null {
  if (!fait.isTrue || !fait.victimId || fait.victimId === ctx.pcId || fait.gravity === "mineur") return null;
  const kind = NATURE_DU_TORT[fait.kind];
  if (!kind) return null;
  const victime = fait.victimId;
  const connait = (id: string) => fait.named || (ctx.connaissentLePersonnage?.has(id) ?? false);
  const temoins = [...new Set(fait.witnessIds)].filter((id) => id !== ctx.pcId && (id !== victime || LA_VICTIME_SAIT.has(kind)));
  const savent = temoins.filter(connait);
  const knownBy = [...new Set([...(kind === "betrayal" ? [victime] : []), ...savent])].slice(0, 12);
  const seenBy = temoins.filter((id) => !savent.includes(id)).length + Math.max(0, fait.anonymousWitnesses);
  return {
    id: wrongId(ctx.semaine, victime, kind),
    kind,
    gravity: GRAVITE[fait.gravity],
    week: ctx.semaine,
    siteId: ctx.siteId,
    victimId: victime,
    authorId: ctx.pcId,
    knownBy,
    cause: { kind: "deed", id: fait.id, ...(ctx.repondA ? { wrongId: ctx.repondA.id } : {}) },
    rank: ctx.repondA ? Math.min(20, ctx.repondA.rank + 1) : 0,
    status: "live",
    answers: [],
    ...(seenBy > 0 ? { seenBy: Math.min(999, seenBy) } : {}),
    ...(ctx.indice ? { clue: true } : {}),
  };
}

/** V4-301 — Le commerce du personnage a fait fermer celui de cette personne : une ruine, sans autre témoin qu'elle, et elle sait à qui elle la doit. */
export const tortDeRuine = (victime: string, ctx: { semaine: number; siteId: string; pcId: string }): Wrong => ({
  id: wrongId(ctx.semaine, victime, "ruin"),
  kind: "ruin",
  gravity: "notable",
  week: ctx.semaine,
  siteId: ctx.siteId,
  victimId: victime,
  authorId: ctx.pcId,
  knownBy: [victime],
  cause: { kind: "city_event", id: `shop_closes:${victime}` },
  rank: 0,
  status: "live",
  answers: [],
});

/**
 * Le tort auquel répond la personne que le personnage vient de frapper : elle
 * menait contre lui une intrigue de suite (le vengeur, le maître chanteur, le
 * plaignant). Tuer le vengeur écrit alors un tort de rang supérieur, porté
 * par ceux qui restent ; le tort d'origine ne se ferme pas pour autant.
 */
export function tortAuquelIlRepond(
  victimId: string,
  intrigues: readonly { state: IntrigueState; template: IntrigueTemplate }[],
  bloc: WrongsBlockData,
  pcId: string,
): Wrong | null {
  for (const { state, template } of intrigues) {
    if (state.status !== "active" || !state.wrongId || !template.follows) continue;
    if (state.roles[template.roles[0]!.key] !== victimId) continue;
    const tort = bloc.live.find((t) => t.id === state.wrongId);
    if (tort && tort.authorId === pcId) return tort;
  }
  return null;
}

// ——— La recherche : ce que la rumeur apporte (§14) ———

/** Ce que la ville raconte d'un haut fait (une rumeur du personnage, déjà calculée par `rumeursDuPorteur`). */
export interface RumeurDuTort {
  deedId: string;
  deedKind: DeedKind;
  victimId: string | null;
  isTrue: boolean;
  portee: number;
  /** La déformation qu'en entend la ville. */
  kind: Deformation;
}

/** Les gens qu'une rumeur « d'un étranger » désigne le plus volontiers : ceux qui passent. */
const SUSPECTS_COMMODES: readonly string[] = ["voyageur", "marchand_ambulant", "pelerin", "messager", "journalier", "malfrat", "revendeur"];

/**
 * L'innocent que désigne une rumeur déformée en « mauvais coupable » : une
 * personne de la ville, ni victime, ni porteuse, ni témoin qui sait, de
 * préférence quelqu'un qui passe. Tirée à graine fixe (tort, graine).
 */
export function innocentDeLaRumeur(tort: Wrong, vivier: Pick<CastPool, "siteId" | "people">, exclus: ReadonlySet<string>, graine: number): string | null {
  const libres = vivier.people.filter((p) => p.siteId === vivier.siteId && !p.isPlayer && p.id !== tort.victimId && p.id !== tort.authorId && !tort.knownBy.includes(p.id) && !exclus.has(p.id));
  const commodes = libres.filter((p) => SUSPECTS_COMMODES.includes(p.archetype ?? ""));
  const parmi = (commodes.length > 0 ? commodes : libres).map((p) => p.id).sort();
  if (parmi.length === 0) return null;
  return parmi[deriveSeed(graine, "innocent", tort.id) % parmi.length]!;
}

/**
 * La piste qu'ouvre la rumeur pour un chercheur (§14) :
 * - pour un tort du personnage, la portée de la rumeur de son haut fait ; si
 *   la ville l'entend en « mauvais coupable », un innocent est désigné ;
 * - pour le tort d'un autre, une rumeur FAUSSE qui prête au personnage le même
 *   acte sur la même victime le désigne à tort.
 */
export function pisteDuTort(
  tort: Wrong,
  rumeurs: readonly RumeurDuTort[],
  ctx: { pcId: string; vivier: Pick<CastPool, "siteId" | "people">; exclus?: ReadonlySet<string>; graine: number },
): PisteDeRecherche {
  if (tort.authorId === ctx.pcId && tort.cause.kind === "deed") {
    const r = rumeurs.find((x) => x.deedId === tort.cause.id);
    if (!r) return {};
    const innocent = r.kind === "mauvais_coupable" ? innocentDeLaRumeur(tort, ctx.vivier, ctx.exclus ?? new Set(), ctx.graine) : null;
    return { portee: r.portee, ...(innocent ? { innocentId: innocent } : {}) };
  }
  const fausse = rumeurs.find((x) => !x.isTrue && x.victimId === tort.victimId && NATURE_DU_TORT[x.deedKind] === tort.kind);
  return fausse ? { portee: fausse.portee, innocentId: ctx.pcId } : {};
}

// ——— Le prix de la réparation (§15.4) ———

/**
 * Le train de vie d'une personne, d'après son archétype de vie (V3.2-29). Sans
 * archétype connu : modeste. À valider par l'auteur (règle 8 : aucun chiffre
 * de l'IA, la table est une donnée du noyau).
 */
export const PALIER_DE_L_ARCHETYPE: Readonly<Record<string, PalierDeVie>> = {
  noble: "aristocratique",
  marchand_etabli: "riche",
  pretre: "confortable",
  artisan: "modeste",
  garde: "modeste",
  messager: "modeste",
  marchand_ambulant: "modeste",
  voyageur: "modeste",
  personnel_de_lieu: "pauvre",
  journalier: "pauvre",
  pilier_de_bar: "pauvre",
  joueur: "pauvre",
  vieillard: "pauvre",
  pelerin: "pauvre",
  malfrat: "pauvre",
  revendeur: "modeste",
  enfant: "pauvre",
  saltimbanque: "pauvre",
  mercenaire: "modeste",
  refugie: "pauvre",
};

/** Combien de jours de la vie de la victime une réparation rachète : un mois, un an, dix ans (§15.4). */
export const JOURS_DE_REPARATION: Readonly<Record<WrongGravity, number>> = { notable: 30, marquant: 365, legendaire: 3650 };

export function palierDeLaVictime(archetype: string | null): PalierDeVie {
  return PALIER_DE_L_ARCHETYPE[archetype ?? ""] ?? "modeste";
}

/** Le prix de la réparation, en pièces de cuivre : le train de vie de la victime sur la durée de la gravité. */
export function prixDeLaReparation(tort: Pick<Wrong, "gravity">, palier: PalierDeVie, tables: TablesDeServices = SERVICES_SRD): number {
  return tables.trainDeVieCp[palier] * JOURS_DE_REPARATION[tort.gravity];
}
