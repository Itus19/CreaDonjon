import { normalizeForMatching } from "../linker/normalize";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import type { BesoinDOrigine, OriginBlockData } from "../schemas/rule-blocks/birthBlocks";
import { pratiquantsPourMille, type CranDeCanalisation } from "./canalisation";
import type { FoiDeVille } from "./courants";
import { formeDeSociete, villeDuPresent } from "./groupes";
import type { Parler } from "./parlers";
import type { Lettres } from "./savoirs";
import { savoirsDeLaPage } from "./savoirsEnVille";
import { admetUneFormeDure, ADMISE, statutDeForme } from "./servitude";
import { travailDeLaPage } from "./travailEnVille";
import type { Secteur } from "./travail";

/**
 * V5-25 (`specs/regles-sans-classes.md` §5.2) — ce que le monde sait d'un lieu
 * et d'une année de naissance : les origines qu'on peut y avoir, la langue
 * qu'on y parle, la foi qu'on y suit, les malheurs de ces années-là. Tout se
 * lit sur la page de la ville, rien n'est gardé ni tiré. Module PUR.
 */

export interface TerreDeNaissance {
  /** `undefined` : la page ne le dit pas, et la table en décide. */
  besoins: Partial<Record<BesoinDOrigine, boolean>>;
  /** Les métiers de la page, leur part de la ville ; `null` : elle n'en nomme aucun. */
  metiers: readonly { cle: string; part: number }[] | null;
  langue: Parler | null;
  foi: FoiDeVille | null;
  lettres: Lettres | null;
  /** Ce qui a frappé la ville pendant l'enfance : l'année, et les mots de la page. */
  malheurs: readonly (readonly [number, string])[];
  /** Combien de gens, sur cent, vivent de chaque chose. */
  poids: Readonly<Partial<Record<BesoinDOrigine, number>>>;
}

/** À partir d'ici, une ville a ses auberges, ses scribes et ses saltimbanques (choix maison). */
const AMES_D_UN_BOURG = 1_000;
/** Et de quoi faire vivre une bande (choix maison). */
const AMES_D_UN_MILIEU = 3_000;

/** `naissance` : l'année, et l'âge adulte de son espèce ; `null` : on ne la sait pas, et aucun malheur ne lui revient. */
export function terreDeNaissance(s: SettlementBlockData, naissance: { annee: number; adulte: number } | null, canalisation?: CranDeCanalisation): TerreDeNaissance {
  const h = s.history_present;
  const travail = travailDeLaPage(s);
  const savoirs = savoirsDeLaPage(s);
  const traces = new Set<string>((h?.traces ?? []).map((t) => t.key));
  const institutions = new Set<string>((h?.society?.institutions ?? []).map((i) => i.key));
  const [possedent, travaillent, prient, arment, ecartes] = h?.society?.classes ?? [6, 80, 4, 3, 7];
  const poidsDesSecteurs = travail ? Object.values(travail.ville.poids).reduce((a, b) => a + b, 0) : 0;
  const secteur = (x: Secteur): boolean | undefined => (travail ? travail.regimes.some((r) => r.secteur === x) : undefined);
  const partDuSecteur = (x: Secteur): number | undefined => (travail && poidsDesSecteurs > 0 ? (travaillent! * travail.ville.poids[x]) / poidsDesSecteurs : undefined);
  const loi = h?.bondage?.law;
  // Une école de magie se prouve : l'histoire l'a fondée, ou l'école de la ville vit là où la magie a ses praticiens.
  const magie = !traces.has("magic_ban") && (traces.has("magic_school") || (institutions.has("school") && (h?.magic === "known" || h?.magic === "everywhere")));
  const besoins: Record<BesoinDOrigine, boolean | undefined> = {
    land: secteur("land"),
    wilds: secteur("wilds"),
    mines: secteur("mines") ?? (s.resources ? s.resources.some((r) => r !== "timber") : undefined),
    workshops: secteur("workshops"),
    trade: secteur("trade"),
    port: s.townFeatures?.port ?? undefined,
    town: s.population >= AMES_D_UN_BOURG,
    garrison: h?.society ? arment! > 0 : undefined,
    nobility: h?.society ? possedent! > 0 && formeDeSociete(villeDuPresent(s)) !== "bands" : undefined,
    bondage: loi ? h!.bondage!.share > 0 || admetUneFormeDure(loi) || statutDeForme(loi, "serfdom") === ADMISE : undefined,
    faith: h?.faiths ? h.faiths.length > 0 : undefined,
    learning: savoirs ? savoirs.lettres !== "none" || savoirs.ecole : undefined,
    magic_school: magie,
    outlaws: h ? s.population >= AMES_D_UN_MILIEU || institutions.has("smugglers") || (h.bands?.length ?? 0) > 0 : undefined,
  };
  const poids: Record<BesoinDOrigine, number | undefined> = {
    land: partDuSecteur("land"),
    wilds: partDuSecteur("wilds"),
    mines: partDuSecteur("mines"),
    workshops: partDuSecteur("workshops"),
    trade: partDuSecteur("trade"),
    port: undefined,
    town: undefined,
    garrison: arment,
    nobility: possedent,
    bondage: h?.bondage?.share,
    faith: prient,
    learning: prient,
    magic_school: pratiquantsPourMille(h?.magic ?? "absent", canalisation) / 10,
    outlaws: ecartes,
  };
  const parts = s.trades.reduce((n, t) => n + t.share, 0);
  return {
    besoins: dits(besoins),
    metiers: s.trades.length > 0 ? s.trades.map((t) => ({ cle: t.key, part: t.share / parts })) : null,
    langue: h?.languages?.people ?? null,
    foi: h?.faiths?.[0] ?? null,
    lettres: savoirs?.lettres ?? null,
    malheurs: naissance ? (h?.memory ?? []).filter(([an]) => an >= naissance.annee && an <= naissance.annee + naissance.adulte) : [],
    poids: dits(poids),
  };
}

/** Une page lue avec toute sa mémoire : l'écran de création change d'âge sans la relire (V5-26). */
export const TOUTE_LA_MEMOIRE = { annee: -1e9, adulte: 2e9 } as const;
/** La même terre, avec les seuls malheurs de cette enfance ; sans année connue, aucun ne lui revient. */
export function terreALaNaissance(terre: TerreDeNaissance | null, naissance: { annee: number; adulte: number } | null): TerreDeNaissance | null {
  return terre && { ...terre, malheurs: naissance ? terre.malheurs.filter(([an]) => an >= naissance.annee && an <= naissance.annee + naissance.adulte) : [] };
}

const dits = <T>(r: Record<BesoinDOrigine, T | undefined>): Partial<Record<BesoinDOrigine, T>> => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined));

const SANS_CELA: Readonly<Record<BesoinDOrigine, string>> = {
  land: "Personne n'y vit de la terre.",
  wilds: "Personne n'y vit des bois ni des landes.",
  mines: "On n'y creuse aucune mine.",
  workshops: "On n'y tient aucun atelier.",
  trade: "On n'y vit pas du négoce.",
  port: "La ville n'a pas de port.",
  town: "Le lieu est trop petit pour cela.",
  garrison: "Personne n'y porte les armes.",
  nobility: "Personne n'y tient un rang.",
  bondage: "Personne n'y est tenu par un autre.",
  faith: "On n'y suit aucune foi.",
  learning: "Personne n'y sait lire.",
  magic_school: "La ville n'a pas d'école de magie.",
  outlaws: "Aucune bande n'y vit.",
};

/** Une clé de métier est un nom affiché (« bûcheron·ne ») : on le lit par son début. */
export const estLeMetier = (cle: string, debut: string): boolean => normalizeForMatching(cle).startsWith(normalizeForMatching(debut));

/** Pourquoi cette origine n'existe pas ici, en mots ; `null` : on peut y grandir ainsi. Sans lieu (`null`), la table décide. */
export function refusDeLOrigine(o: Pick<OriginBlockData, "needs" | "trades">, terre: TerreDeNaissance | null): string | null {
  if (!terre) return null;
  const manque = o.needs?.find((b) => terre.besoins[b] === false);
  if (manque) return SANS_CELA[manque];
  if (o.trades && terre.metiers && !o.trades.some((debut) => terre.metiers!.some((m) => estLeMetier(m.cle, debut)))) return "Aucun de ces métiers ne se pratique ici.";
  return null;
}

/** Une origine dont rien ne dit la part : peu de gens. */
const PART_ORDINAIRE = 3;
export function poidsDeLOrigine(o: Pick<OriginBlockData, "needs" | "trades">, terre: TerreDeNaissance | null): number {
  const metier = o.trades && terre?.metiers ? terre.metiers.filter((m) => o.trades!.some((d) => estLeMetier(m.cle, d))).reduce((n, m) => n + m.part * 80, 0) : 0;
  const besoins = (o.needs ?? []).flatMap((b) => terre?.poids[b] ?? []);
  return Math.max(0.1, metier > 0 ? metier : besoins.length > 0 ? Math.min(...besoins) : PART_ORDINAIRE);
}

export interface OrigineOfferte<O> {
  origine: O;
  /** Sa part parmi les naissances d'ici, de 0 à 1. */
  part: number;
}
/** Les origines qu'on peut avoir ici, la plus commune d'abord. */
export function originesOffertes<O extends Pick<OriginBlockData, "needs" | "trades">>(origines: readonly O[], terre: TerreDeNaissance | null): OrigineOfferte<O>[] {
  const offertes = origines.filter((o) => refusDeLOrigine(o, terre) === null).map((origine) => ({ origine, part: poidsDeLOrigine(origine, terre) }));
  const total = offertes.reduce((n, o) => n + o.part, 0);
  return offertes.map((o) => ({ ...o, part: o.part / total })).sort((a, b) => b.part - a.part);
}
