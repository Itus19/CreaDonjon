import { z } from "zod";
import { deriveSeed } from "../worldgen/seed";
import type { CleDInstitution } from "../worldgen/societe";
import type { DeedKind } from "./natures";

/**
 * V4-275 (specs/reputation.md §9) — Le savoir comme monnaie : ce que le
 * personnage sait se vend à qui le cherche, et le renom gagné auprès d'un
 * groupe s'y dépense.
 *
 * Tout se décide ici, d'après des faits que le moteur tient déjà (ADR 0148) :
 * qui paierait pour quel fait se relit à chaque offre, et n'est stocké qu'une
 * fois vendu. Le registre garde les ventes et les dépenses ; le renom qui en
 * reste se recalcule (règle 16). Les prix et les plafonds sont des choix
 * maison : les règles de D&D n'en donnent pas.
 *
 * Module PUR ; les tirages sont à graine fixe.
 */

// ——— Ce qui se vend ———

export const SORTES_DE_FAIT = ["secret", "affaire", "nouvelle", "lieu", "recit", "trafic"] as const;
export type SorteDeFait = (typeof SORTES_DE_FAIT)[number];
export type CleDeFait = `fact-${string}`;

/** Un fait que le personnage tient, tel que l'offre le propose. */
export interface FaitSu {
  cle: CleDeFait;
  sorte: SorteDeFait;
  /** Ce que la liste en montre à la personne qui joue : elle le sait déjà. */
  libelle: string;
  /** La personne que la vente livre ; `null` : personne. */
  sur: { id: string; nom: string } | null;
  /** Celles et ceux que le fait concerne à leurs dépens : la cible d'une affaire, les victimes de la personne livrée. */
  victimes: readonly string[];
  /** Ce qu'il lui reste de fraîcheur, de 0 à 1. */
  fraicheur: number;
  /** Une nouvelle dont on se garde quand on l'apprend à temps. */
  utile?: boolean;
}

/** Une clé courte et stable pour un fait dont l'identifiant n'est pas celui d'une page. */
export const cleDeFait = (sorte: SorteDeFait, id: string): CleDeFait => (/^[0-9a-f-]{36}$/i.test(id) ? `fact-${sorte}-${id}` : `fact-${sorte}-${deriveSeed(0, "fait", id)}`);

/** Un secret ne vaut plus que la moitié au bout d'une saison sans servir. */
const DEMI_VIE_D_UN_SECRET = 24 * 91;
export const fraicheurDUnSecret = (heures: number): number => Math.pow(0.5, Math.max(0, heures) / DEMI_VIE_D_UN_SECRET);
/** Une nouvelle vaut l'avance qu'elle donne : pleine à trois jours et plus, presque rien quand la route l'apporte ce soir. */
export const fraicheurDUneNouvelle = (dans: number | null): number => (dans === null ? 1 : Math.min(1, Math.max(0, dans / 72)));

// ——— Qui le cherche ———

export const GENRES_DE_GROUPE = ["victime", "rival", "institution", "faction", "garde", "temple", "bande", "marchands", "metiers"] as const;
export type GenreDeGroupe = (typeof GENRES_DE_GROUPE)[number];

export interface Groupe {
  /** Ce qui le désigne d'une fois sur l'autre : une page, ou la ville et ce qu'il y est. */
  cle: string;
  genre: GenreDeGroupe;
  nom: string;
  institution?: CleDInstitution;
}

/** Ce que chaque sorte de fait vaut pour chaque sorte de groupe ; absent : cela ne l'intéresse pas. */
const APPETIT: Readonly<Record<SorteDeFait, Readonly<Partial<Record<GenreDeGroupe, number>>>>> = {
  secret: { victime: 3, rival: 3, bande: 2, institution: 1 },
  affaire: { victime: 3, garde: 3, rival: 2, institution: 2, bande: 1 },
  nouvelle: { marchands: 2, institution: 2, garde: 1, temple: 1, bande: 1, metiers: 1, faction: 1 },
  lieu: { bande: 2, temple: 2, institution: 1, marchands: 1, faction: 1 },
  recit: { temple: 2, institution: 2 },
  trafic: { garde: 3, institution: 2, marchands: 2, temple: 1 },
};
/** Ce que certaines institutions cherchent plus que les autres. */
const APPETIT_D_INSTITUTION: Readonly<Partial<Record<CleDInstitution, Partial<Record<SorteDeFait, number>>>>> = {
  faith_tribunal: { secret: 3 },
  school: { recit: 3, lieu: 2 },
  merchant_guild: { nouvelle: 3, trafic: 3 },
};

/** Qui sert un camp paie en pièces, qui tient un rang paie en considération. */
export const PAIE_EN_PIECES: ReadonlySet<GenreDeGroupe> = new Set(["victime", "rival", "bande", "marchands"]);
/** Une unité de valeur, en cuivre : cinq pièces d'or. */
const CP_PAR_POINT = 500;
/** Chaque groupe qui le sait déjà en ôte autant. */
const DEJA_VENDU_AILLEURS = 0.6;
/** Sous ce seuil, le fait ne vaut plus rien pour personne. */
const VALEUR_MINIMALE = 0.3;

const appetitDe = (f: Pick<FaitSu, "sorte" | "utile">, g: Groupe): number => {
  const base = (g.institution ? APPETIT_D_INSTITUTION[g.institution]?.[f.sorte] : undefined) ?? APPETIT[f.sorte][g.genre] ?? 0;
  // Une alerte à temps vaut un cran de plus pour qui en a la charge.
  return base > 0 && f.utile ? Math.min(3, base + 1) : base;
};

// ——— Le registre ———

export const VENTES_GARDEES = 80;
export const DEPENSES_GARDEES = 60;
export const RECETTES_GARDEES = 40;
export const DEMANDES_FAITES = ["secret", "recette", "adresse", "service", "lecon"] as const;
export type SorteDeDemande = (typeof DEMANDES_FAITES)[number];

export const zRegistreDuSavoir = z.object({
  ventes: z.array(z.object({ fait: z.string().min(1).max(80), groupe: z.string().min(1).max(160), heure: z.number().int(), renom: z.number().int().min(0).max(10) })).max(VENTES_GARDEES).default([]),
  depenses: z.array(z.object({ personne: z.string().min(1).max(80), groupe: z.string().min(1).max(160), quoi: z.enum(DEMANDES_FAITES), cout: z.number().int().min(0).max(20), heure: z.number().int() })).max(DEPENSES_GARDEES).default([]),
  /** Les objets dont le personnage a obtenu la recette (clés de règle). */
  recettes: z.array(z.string().min(1).max(120)).max(RECETTES_GARDEES).default([]),
});
export type RegistreDuSavoir = z.infer<typeof zRegistreDuSavoir>;
export const REGISTRE_VIDE: RegistreDuSavoir = { ventes: [], depenses: [], recettes: [] };

// ——— La vente ———

export type IssueDeLaVente =
  | { issue: "achete"; groupe: Groupe; cp: number; renom: number }
  /** Ce groupe le tient déjà du personnage. */
  | { issue: "deja" }
  /** Le fait n'intéresse pas cette personne, ou ne vaut plus rien. */
  | { issue: "indifferent" }
  /** Elle est la personne livrée, ou l'une des siennes : elle n'achète pas, et la prévient. */
  | { issue: "protege" };

export interface Acheteur {
  id: string;
  /** Tous les groupes dont elle est, dans l'ordre où elle les sert. */
  groupes: readonly Groupe[];
  /** Celles et ceux qu'elle ne trahit pas. */
  siens: ReadonlySet<string>;
  /** Celles et ceux à qui elle en veut (relations `rival_of`, `hates`). */
  rivaux: ReadonlySet<string>;
}

/** Les groupes d'une personne face à ce fait : ses raisons à elle d'abord. */
function groupesFace(fait: FaitSu, a: Acheteur): Groupe[] {
  const victime = fait.victimes.find((v) => v === a.id || a.siens.has(v));
  return [
    // Une maison n'achète qu'une fois : la clé est la victime, pas qui paie.
    ...(victime !== undefined ? [{ cle: `maison:${victime}`, genre: "victime" as const, nom: "les siens" }] : []),
    ...(fait.sur && a.rivaux.has(fait.sur.id) ? [{ cle: `rival:${a.id}`, genre: "rival" as const, nom: "sa rancune" }] : []),
    ...a.groupes,
  ];
}

export function vendre(fait: FaitSu, a: Acheteur, registre: RegistreDuSavoir): IssueDeLaVente {
  if (fait.sur && (fait.sur.id === a.id || a.siens.has(fait.sur.id))) return { issue: "protege" };
  const interesses = groupesFace(fait, a)
    .map((groupe) => ({ groupe, appetit: appetitDe(fait, groupe) }))
    .filter((x) => x.appetit > 0);
  if (interesses.length === 0) return { issue: "indifferent" };
  // Ce qu'elle a appris pour un groupe, elle le sait pour tous les siens.
  if (interesses.some((x) => registre.ventes.some((v) => v.fait === fait.cle && v.groupe === x.groupe.cle))) return { issue: "deja" };
  const { groupe, appetit } = interesses.reduce((m, x) => (x.appetit > m.appetit ? x : m));
  const ailleurs = new Set(registre.ventes.filter((v) => v.fait === fait.cle).map((v) => v.groupe)).size;
  const valeur = appetit * fait.fraicheur * Math.pow(DEJA_VENDU_AILLEURS, ailleurs);
  if (valeur < VALEUR_MINIMALE) return { issue: "indifferent" };
  return PAIE_EN_PIECES.has(groupe.genre)
    ? { issue: "achete", groupe, cp: Math.max(100, Math.round((valeur * CP_PAR_POINT) / 100) * 100), renom: 0 }
    : { issue: "achete", groupe, cp: 0, renom: Math.max(1, Math.round(valeur)) };
}

export const noterLaVente = (r: RegistreDuSavoir, v: { fait: string; groupe: string; heure: number; renom: number }): RegistreDuSavoir => ({ ...r, ventes: [...r.ventes, v].slice(-VENTES_GARDEES) });

/** Ce que chaque sorte d'acheteur ébruite, en centièmes : la garde arrête, une bande fait chanter. */
const EBRUITE: Readonly<Record<GenreDeGroupe, number>> = { victime: 60, rival: 60, garde: 70, bande: 65, institution: 40, faction: 40, temple: 30, marchands: 35, metiers: 35 };

/** La personne vendue l'apprend-elle ? Toujours la même réponse pour la même vente. */
export function lApprend(p: { graine: number; fait: CleDeFait; groupe: Groupe }): boolean {
  return deriveSeed(p.graine, "vente", p.fait, p.groupe.cle) % 100 < EBRUITE[p.groupe.genre];
}

// ——— Le renom ———

/** Un haut fait, tel que le renom d'un groupe le lit. */
export interface ActePourLeRenom {
  kind: DeedKind;
  victimId: string | null;
  factionId: string | null;
  witnessIds: readonly string[];
  isTrue: boolean;
}

const POIDS_DES_ACTES: Readonly<Partial<Record<DeedKind, number>>> = {
  sauvetage: 3, liberation: 3, complot_dejoue: 3, protection: 2, guerison: 1, charite: 1, service_rendu: 1, monstre_vaincu: 1, clemence: 1,
  meurtre: -4, trahison: -3, profanation: -2, agression: -2, vol: -2, escroquerie: -2, menace: -1, humiliation: -1,
};

/**
 * Le renom qui reste au personnage auprès d'un groupe : ce que ses ventes y ont
 * valu, plus ses actes envers les siens ou sous les yeux de la personne qui en
 * parle, moins ce qu'il y a déjà dépensé.
 */
export function renomAupresDe(groupe: Groupe, personne: Pick<Acheteur, "id">, r: RegistreDuSavoir, actes: readonly ActePourLeRenom[]): number {
  const page = groupe.genre === "faction" ? groupe.cle.slice("faction:".length) : null;
  const deSesActes = actes.reduce((s, a) => {
    if (!a.isTrue) return s;
    const laConcerne = (page !== null && a.factionId === page) || a.victimId === personne.id || a.witnessIds.includes(personne.id);
    return laConcerne ? s + (POIDS_DES_ACTES[a.kind] ?? 0) : s;
  }, 0);
  const vendu = r.ventes.reduce((s, v) => (v.groupe === groupe.cle ? s + v.renom : s), 0);
  const depense = r.depenses.reduce((s, d) => (d.groupe === groupe.cle ? s + d.cout : s), 0);
  return Math.max(0, vendu + deSesActes - depense);
}

/** Ce que coûte chaque demande, en renom. */
export const COUT_DES_DEMANDES: Readonly<Record<SorteDeDemande, number>> = { adresse: 1, secret: 2, recette: 3, service: 3, lecon: 5 };
/** Une même personne n'accorde pas plus que cela, quel que soit le renom. */
export const PLAFOND_PAR_PERSONNE = 5;

export type IssueDeLaDemande = { issue: "accorde"; cout: number } | { issue: "sans_renom" } | { issue: "plafond" } | { issue: "rien" };

/** `disponible` : cette personne a de quoi répondre (une recette que le personnage ignore, une adresse…). */
export function demander(p: { quoi: SorteDeDemande; groupe: Groupe; personne: Pick<Acheteur, "id">; registre: RegistreDuSavoir; actes: readonly ActePourLeRenom[]; disponible: boolean }): IssueDeLaDemande {
  const cout = COUT_DES_DEMANDES[p.quoi];
  if (renomAupresDe(p.groupe, p.personne, p.registre, p.actes) < cout) return { issue: "sans_renom" };
  const deja = p.registre.depenses.reduce((s, d) => (d.personne === p.personne.id ? s + d.cout : s), 0);
  if (deja + cout > PLAFOND_PAR_PERSONNE) return { issue: "plafond" };
  return p.disponible ? { issue: "accorde", cout } : { issue: "rien" };
}

export const noterLaDepense = (r: RegistreDuSavoir, d: RegistreDuSavoir["depenses"][number]): RegistreDuSavoir => ({ ...r, depenses: [...r.depenses, d].slice(-DEPENSES_GARDEES) });
export const retenirLaRecette = (r: RegistreDuSavoir, cle: string): RegistreDuSavoir => (r.recettes.includes(cle) ? r : { ...r, recettes: [...r.recettes, cle].slice(-RECETTES_GARDEES) });

// ——— Les groupes d'une personne ———

const GROUPE_DU_METIER: Readonly<Record<string, { genre: GenreDeGroupe; nom: string }>> = {
  garde: { genre: "garde", nom: "la garde" },
  pretre: { genre: "temple", nom: "le temple" },
  malfrat: { genre: "bande", nom: "le milieu" },
  marchand_etabli: { genre: "marchands", nom: "les gens de commerce" },
  marchand_ambulant: { genre: "marchands", nom: "les gens de commerce" },
  artisan: { genre: "metiers", nom: "les gens de métier" },
};

/** Les groupes au nom desquels elle peut acheter et rendre : ses factions, son institution, puis son métier. */
export function groupesDe(p: { archetype: string | null; ville: string; factions: readonly { id: string; nom: string }[]; institution: { cle: CleDInstitution; nom: string } | null }): Groupe[] {
  const metier = p.archetype ? GROUPE_DU_METIER[p.archetype] : undefined;
  return [
    ...p.factions.map((f) => ({ cle: `faction:${f.id}`, genre: "faction" as const, nom: f.nom })),
    ...(p.institution ? [{ cle: `institution:${p.institution.cle}:${p.ville}`, genre: "institution" as const, nom: p.institution.nom, institution: p.institution.cle }] : []),
    ...(metier ? [{ cle: `${metier.genre}:${p.ville}`, ...metier }] : []),
  ];
}

const FONT_DES_RECETTES: ReadonlySet<GenreDeGroupe> = new Set(["metiers", "temple"]);
const INSTITUTIONS_A_RECETTES: ReadonlySet<CleDInstitution> = new Set(["craft_guilds", "temple_order", "school"]);
export const donneDesRecettes = (g: Groupe): boolean => FONT_DES_RECETTES.has(g.genre) || (g.institution !== undefined && INSTITUTIONS_A_RECETTES.has(g.institution));
/** Qui peut glisser un mot en faveur du personnage auprès de la garde. */
export const peutClasserUneAffaire = (g: Groupe): boolean => g.genre === "garde" || g.institution === "town_council" || g.institution === "military_order";
