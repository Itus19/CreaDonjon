import { FAMILLES_NOURRICIERES, type FamilleDeDenree } from "../economie/familles";
import { corruptionDe, mainsDe } from "./contestation";
import type { Groupe } from "./groupes";
import { cleDeLoi, denreesDuMetier, loiDeLaCle, type Loi } from "./lois";
import type { Parente } from "./parente";
import { aVoix, poidsDuGroupe, type Regime } from "./regimeAxes";
import { INSTITUTIONS, type Classe, type CleDInstitution } from "./societe";

/**
 * V4-277 (`specs/societes.md` §2.7) — une loi peut être réclamée. Le groupe
 * organisé qui pèse le plus et à qui il manque quelque chose le demande ; le
 * pouvoir donne, refuse ou vend. Les demandes sont fermées, par genre de
 * groupe. Aucun dé. Toute la table est un choix maison.
 *
 * Module PUR.
 */

/** Ce qu'on réclame : une loi à poser, une loi à lever, ou la voix. */
export type Demande = { sorte: "pose"; loi: Extract<Loi, { sorte: "edict" | "trace" }> } | { sorte: "leve"; loi: Extract<Loi, { sorte: "edict" }> } | { sorte: "voix" };

/** « pose:trace:charter », « leve:edict:tax:salt », « voix » : ce que le journal garde. */
export const cleDeDemande = (d: Demande): string => (d.sorte === "voix" ? "voix" : `${d.sorte}:${cleDeLoi(d.loi)}`);
export function demandeDeLaCle(cle: string): Demande | null {
  if (cle === "voix") return { sorte: "voix" };
  const loi = loiDeLaCle(cle.slice(cle.indexOf(":") + 1));
  if (cle.startsWith("pose:") && (loi?.sorte === "edict" || loi?.sorte === "trace")) return { sorte: "pose", loi };
  if (cle.startsWith("leve:") && loi?.sorte === "edict") return { sorte: "leve", loi };
  return null;
}

export const REPONSES_AU_DEMANDEUR = ["given", "sold", "refused"] as const;
export type ReponseAuDemandeur = (typeof REPONSES_AU_DEMANDEUR)[number];

export interface SituationDesDemandes {
  regime: Regime;
  /** Les lois en vigueur. */
  lois: readonly Loi[];
  /** Le pain est cher ou manque dans l'État. */
  cherte: boolean;
  /** Le vin et la bière heurtent la foi de la ville. */
  pieuse: boolean;
  /** On ne s'y entraide guère : tenir quelqu'un par ses dettes n'y choque pas. */
  dure: boolean;
  /** L'État a déjà tous les édits qu'il peut tenir. */
  editsPleins: boolean;
  /** En années de recette. */
  tresor: number;
  /** V4-330 : les usages de famille de la capitale ; absents d'un monde où la parenté est restée simple. */
  parente?: Pick<Parente, "unions" | "inheritance" | "exchange">;
  /** On y tient haut la liberté : l'école y porte les idées neuves. */
  libre?: boolean;  /** V4-333 (§5.7) : ce qui fait réclamer les lois du travail ; absent d'un monde où le travail est resté simple. */
  travail?: { brasManquent: boolean; terreManque: boolean; rangHaut: boolean };
}

/** Sous cette organisation, un groupe se plaint, il ne réclame pas. */
const ORGANISE = 0.35;
/** Ce qu'un groupe doit peser, partagé entre les mains qui doivent dire oui. */
const POIDS_QUI_OBTIENT = 0.02;
const BOURSE_QUI_ACHETE = 0.5;
const TRESOR_QUI_VEND = 1;

const classeDe = (g: Groupe): Classe | null => (g.genre === "class" ? (g.cle as Classe) : g.genre === "institution" ? INSTITUTIONS[g.cle as CleDInstitution].classe : null);
const GUILDES: ReadonlySet<string> = new Set<CleDInstitution>(["merchant_guild", "craft_guilds"]);

/** Ce à quoi ce groupe tient le plus, et qu'il n'a pas ; `null` : rien à réclamer. `metiers` : du plus au moins nombreux. */
export function demandeDe(g: Groupe, s: SituationDesDemandes, metiers: readonly string[]): Demande | null {
  if (g.secret || g.genre === "bonded" || g.genre === "band") return null;
  const enVigueur = (f: (l: Loi) => boolean) => s.lois.some(f);
  const trace = (cle: Extract<Loi, { sorte: "trace" }>["trace"]): Demande | null => (enVigueur((l) => l.sorte === "trace" && l.trace === cle) ? null : { sorte: "pose", loi: { sorte: "trace", trace: cle } });
  const edit = (politique: Extract<Loi, { sorte: "edict" }>["politique"], famille: FamilleDeDenree): Demande | null =>
    s.editsPleins || enVigueur((l) => l.sorte === "edict" && l.famille === famille) ? null : { sorte: "pose", loi: { sorte: "edict", politique, famille } };
  const taxe = s.lois.find((l): l is Extract<Loi, { sorte: "edict" }> => l.sorte === "edict" && l.politique === "tax");
  // V4-330 (`specs/societes.md` §4.5) : ce qu'on demande à la loi contre l'usage des maisons.
  const plusieurs = s.parente !== undefined && s.parente.unions !== "one" && s.parente.unions !== "free";
  const voix = (): Demande | null => (aVoix(g, s.regime) ? null : { sorte: "voix" });

  if (GUILDES.has(g.cle) || g.genre === "trade") {
    // On ne réserve pas la vente du pain : une licence porte sur ce qu'on fabrique ou qu'on fait venir.
    const aReserver = (m: string) => denreesDuMetier(m).filter((f) => !FAMILLES_NOURRICIERES.has(f));
    const metier = g.genre === "trade" ? g.cle : metiers.find((m) => aReserver(m).length > 0);
    const denrees = metier === undefined ? [] : aReserver(metier);
    const lourde = s.lois.find((l): l is Extract<Loi, { sorte: "edict" }> => l.sorte === "edict" && (l.politique === "tax" || l.politique === "state_run") && denrees.includes(l.famille));
    if (lourde) return { sorte: "leve", loi: lourde };
    // La charge se demande par une guilde marchande ; les métiers demandent la licence, qui tient les autres dehors.
    return (denrees[0] && edit(g.cle === "merchant_guild" ? "monopoly" : "licensed", denrees[0])) || voix();
  }
  if (g.genre === "people") return trace("charter");
  if (g.genre === "faith") return g.part < 0.5 ? trace("religious_peace") : null;
  if (g.genre === "house") return voix();
  switch (classeDe(g)) {
    case "workers":
      // Les hommes sans épouse, puis les cadet·tes sans part : le pain d'abord.
      return (
        (s.cherte ? edit("price_cap", "grain") : null) ??
        (s.parente?.unions === "many_wives" ? trace("one_spouse") : null) ??
        (s.parente?.inheritance === "eldest" ? trace("equal_shares") : null) ??
        voix()
      );
    case "clergy":
      if (g.cle === "school") return (s.libre && s.parente && s.parente.exchange !== "none" ? trace("no_bride_price") : null) ?? voix();
      return (s.pieuse && plusieurs ? trace("one_spouse") : null) ?? (s.pieuse ? (edit("ban", "drink") ?? trace("inquisition")) : null) ?? voix();
    case "arms":
      return trace("standing_army") ?? voix();
    case "owners":
      return (
        (taxe ? ({ sorte: "leve", loi: taxe } as const) : s.dure ? trace("debt_bondage") : null) ??
        (s.parente?.inheritance === "partition" ? trace("entail") : null) ??
        // V4-333 (§5.7) : quand les bras manquent, le plafond des gages ; quand la terre manque là où le rang compte, l'enclosure.
        (s.travail?.brasManquent ? trace("wage_cap") : null) ??
        (s.travail?.terreManque && s.travail.rangHaut ? trace("enclosure") : null) ??
        voix()
      );
    default:
      return voix();
  }
}

/** Le groupe qui parle le plus fort cette année, et ce qu'il réclame. */
export function quiReclame(groupes: readonly Groupe[], s: SituationDesDemandes): { groupe: Groupe; demande: Demande } | null {
  const metiers = groupes.filter((g) => g.genre === "trade").sort((a, b) => b.part - a.part || (a.cle < b.cle ? -1 : 1)).map((g) => g.cle);
  // Qui n'a pas voix peut réclamer aussi : son nombre et son organisation parlent pour lui.
  const force = (g: Groupe) => (poidsDuGroupe(g, s.regime) + 0.2 * g.part) * g.organisation;
  for (const g of [...groupes].filter((x) => x.organisation >= ORGANISE).sort((a, b) => force(b) - force(a))) {
    const demande = demandeDe(g, s, metiers);
    if (demande) return { groupe: g, demande };
  }
  return null;
}

/** Ce que le pouvoir répond : il donne à qui pèse assez pour les mains qui doivent dire oui, vend à qui paie, refuse sinon. */
export function reponseALaDemande(g: Groupe, d: Demande, s: SituationDesDemandes): ReponseAuDemandeur {
  // La voix ne se donne pas : elle s'achète ou s'arrache.
  if (d.sorte !== "voix" && poidsDuGroupe(g, s.regime) * (0.5 + g.organisation) >= POIDS_QUI_OBTIENT * mainsDe(s.regime)) return "given";
  if (g.bourse >= BOURSE_QUI_ACHETE && corruptionDe(s.regime) >= 0.5 && s.tresor < TRESOR_QUI_VEND) return "sold";
  return "refused";
}

/** La voix qu'on donne à ce groupe : le plus petit cercle où il entre. */
export function voixQuiLAdmet(g: Groupe, r: Regime): Regime["voice"] | null {
  return (["house_heads", "arms", "initiates", "owners", "adults"] as const).find((voice) => aVoix(g, { ...r, voice })) ?? null;
}
