import { SeededRng } from "../dice/rng";
import { dispositionEnvers } from "../psyche/disposition";
import type { RelationshipAxisKey } from "../psyche/keys";
import { deriveSeed } from "../worldgen/seed";
import type { CleDeSujet, SorteDeReplique } from "./conversation";
import { conditionsVraies } from "../plume/conditions";
import { developper, enMemoire, type Tournure } from "../plume/grammaire";
import { avecSonTitre, convientALaLangue, type Langue } from "../plume/niveauDeLangue";
import type { Symbole } from "../plume/symboles";
import { PLUME } from "@/src/i18n/plume";
import { MOTS_DES_MANIERES_FR, VERBES_DES_REPLIQUES_FR } from "@/src/i18n/repliquesFr";

/**
 * V4-229 (`specs/module-joueur-et-solo.md` §B4.12) — Dire ce que le moteur a
 * décidé : une sorte de réplique et une façon de parler entrent, une ou deux
 * phrases de dialogue sortent.
 *
 * Le module reçoit la SORTE, jamais l'issue ni la couche : un mensonge et une
 * vérité prennent les mêmes tournures, au même tirage. Il ne connaît que
 * l'attitude que la personne MONTRE : sa vraie disposition ne s'entend pas.
 *
 * Tout se tire à graine fixe (la partie, la personne, le sujet, l'échange),
 * dans la grammaire de la plume (V4-304, `src/i18n/plume/repliquesFr.ts`).
 * Module PUR.
 */

export const MANIERES = ["bref", "familier", "bavard", "pose", "hesitant"] as const;
export type Maniere = (typeof MANIERES)[number];

export type Ton = "froid" | "neutre" | "chaleureux";

/** Celles qui donnent quelque chose ; les autres gardent, renvoient ou ferment. */
const DONNE: ReadonlySet<SorteDeReplique> = new Set(["se_presenter", "renseigner", "nouvelle", "oui_dire", "se_confier", "offrir_travail", "montrer_carte", "deja_dit"]);

const net = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** La manière d'une façon de parler écrite en clair ; `null` : elle ne s'y lit pas. */
export function maniereLue(register: string): Maniere | null {
  const texte = net(register);
  return MOTS_DES_MANIERES_FR.find(([, racines]) => racines.some((r) => new RegExp(`(?<![a-z])${r}`).test(texte)))?.[0] ?? null;
}

/** Sans façon de parler lisible, une manière tirée une fois pour toutes. */
export const maniereDe = (p: { graine: number; pnj: string; register: string | null }): Maniere =>
  (p.register ? maniereLue(p.register) : null) ?? MANIERES[new SeededRng(deriveSeed(p.graine, "maniere", p.pnj)).nextInt(MANIERES.length)]!;

/** Le ton suit ce que la personne montre : sa façade si elle en porte une. */
export function tonDe(p: { ressenti: Partial<Record<RelationshipAxisKey, number>>; facade: Partial<Record<RelationshipAxisKey, number>> | null }): Ton {
  const montre = dispositionEnvers(p.facade ?? p.ressenti);
  return montre === "fermee" || montre === "reservee" ? "froid" : montre === "neutre" ? "neutre" : "chaleureux";
}

export interface RepliqueADire {
  graine: number;
  pnj: string;
  cle: CleDeSujet | null;
  /** Combien d'échanges avant celui-ci dans la conversation. */
  echange: number;
  sorte: SorteDeReplique;
  maniere: Maniere;
  ton: Ton;
  /** Les tics de sa fiche. */
  tics: readonly string[];
  /** Ce qu'elle dit, en phrases entières. */
  dit?: string | null;
  /** V4-275 : `dit` est déjà toute la réplique (le marché du savoir) : aucune entrée en matière ne l'annonce. */
  nue?: boolean;
  vers?: string | null;
  /** La tournure de sa réplique précédente. */
  derniere?: string | null;
  /** Les tournures lues récemment dans la partie, la plus ancienne d'abord (V4-311). */
  dejaDites?: readonly string[];
  /** Son niveau de langue et sa façon de s'adresser au personnage (V4-318) ; absents, elle parle comme avant. */
  langue?: Langue | null;
}

export interface Replique {
  /** Sans guillemets. */
  texte: string;
  tournure: string;
}

const phrase = (s: string) => {
  const t = s.trim();
  const m = t.charAt(0).toLocaleUpperCase("fr") + t.slice(1);
  return /[.!?…]$/.test(m) ? m : `${m}.`;
};

export function composerLaReplique(r: RepliqueADire): Replique {
  if (r.nue && r.dit) return { texte: phrase(r.dit), tournure: "marche" };
  const rng = new SeededRng(deriveSeed(r.graine, "replique", r.pnj, r.cle ?? "", String(r.echange), r.sorte));
  const vraies = conditionsVraies({ maniere: r.maniere, ton: r.ton, niveau: r.langue?.niveau ?? null });
  const dire = (symbole: Symbole, plus: { cases?: Record<string, string>; dejaDites?: ReadonlySet<string>; garder?: (t: Tournure) => boolean } = {}) => {
    const { langue } = r;
    const garder = langue ? (t: Tournure) => convientALaLangue(t, langue, r.maniere) && (plus.garder?.(t) ?? true) : plus.garder;
    return developper(PLUME, { symbole, vraies, rng, ...plus, ...(garder ? { garder } : {}) });
  };
  const dite = dire(`replique.${r.sorte}`, { cases: { dit: r.dit ?? "", vers: r.vers ?? "" }, dejaDites: enMemoire([...(r.dejaDites ?? []), ...(r.derniere ? [r.derniere] : [])]) })!;
  const corps = dite.texte.trim();
  const tournure = dite.tournures[0]!;
  const rendre = (texte: string): Replique => ({
    texte: avecSonTitre({ texte, titre: r.sorte === "saluer" && r.ton === "froid" ? null : (r.langue?.adresse.titre ?? null), commence: !r.dit || !texte.startsWith(r.dit.trim()), premier: r.echange === 0, graine: deriveSeed(r.graine, "adresse", r.pnj, r.cle ?? "", String(r.echange)) }),
    tournure,
  });

  // Un mot de plus au plus : le salut du premier échange, sinon son attitude, sinon un tic.
  const des = rng.nextInt(100);
  const salut = r.echange === 0 && r.ton !== "froid" && r.sorte !== "saluer" && r.sorte !== "hesiter" && r.sorte !== "prendre_conge";
  if (salut && des < 50) return rendre(`${dire("replique.saluer", { garder: (t) => !t.texte.includes("?") })!.texte} ${corps}`);
  if (r.ton !== "neutre" && r.sorte !== "saluer" && r.sorte !== "hesiter" && des < 80) return rendre(`${corps} ${dire(DONNE.has(r.sorte) ? "attitude.donne" : "attitude.garde")!.texte}`);
  if (r.tics.length > 0 && des % 3 === 0) return rendre(`${corps} ${phrase(r.tics[rng.nextInt(r.tics.length)]!)}`);
  return rendre(corps);
}

/**
 * Le fait donné au fil et au récit : « Bran répond : « … » ». `rapporte` : ce
 * qui se lit sur sa fiche à la troisième personne se dit à côté des guillemets.
 * `incise` : sa voix, quand l'écriture ne la montre pas (V4-309).
 */
export const faitDeLaReplique = (p: { nom: string; sorte: SorteDeReplique; replique: string; incise?: string | null; rapporte?: string | null }): string =>
  `${p.nom} ${VERBES_DES_REPLIQUES_FR[p.sorte]} : « ${p.replique} »${p.incise ? ` ${p.incise}` : ""}${p.rapporte ? ` Ce que le personnage en retient : ${p.rapporte}` : ""}`;
