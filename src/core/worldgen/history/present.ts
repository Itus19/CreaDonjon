import { COMMANDS, LEVIES } from "../armes";
import { POSTES } from "../depense";
import { ASSIETTES, COLLECTORS, TAX_FORMS } from "../finances";
import type { FinancesDeVille } from "../financesPresentes";
import { BONDS, ENTRIES, OWNERS, SECTEURS, WAGE_SETTERS, type SecteurPresent } from "../travail";
import type { FaitsDeParente } from "../parente";
import { FAMILLES_DE_DENREES } from "../../economie/familles";
import type { PolitiquePresente } from "../politiqueEnVille";
import type { DiplomatiePresente } from "../diplomatieEnVille";
import { POLITIQUES, type PolitiqueDuLieu } from "../../economie/politiques";
import { ELIGIBLES, LOIS_DE_SUCCESSION, RAISONS_DE_CRISE, type Trone } from "../succession";
import { NATURES_DE_RUINE, type NatureDeRuine } from "../milieu";
import { etatDuResume, villeDuResume, type HistorySummary } from "../../schemas/blocks/historySummary";
import { NB_NOUVELLES_VALEURS, type Values } from "../valeurs";
import type { SettlementHistoryPresent } from "../../schemas/blocks/settlement";
import type { Langue } from "../langue";
import { CLES_D_ECARTS, STATUTS_DE_FOI, type FoiDeVille } from "../courants";
import { FORMES_DE_MARQUE, type MarqueDeViolence } from "../violence";
import type { Intimates } from "../intime";
import type { Mores } from "../moeurs";
import { CLES_D_INSTITUTIONS, ORIGINES_D_INSTITUTION, STATUTS_DE_GUILDE, type SocietePresente } from "../societe";
import { FORMES_DE_SERVITUDE, MARCHES_AUX_CAPTIFS, TOLEREE, type ServitudePresente } from "../servitude";
import { CAUSES_DE_BANDE, GENRES_DE_BANDE, type BandeDeVille } from "../bandes";
import { GENRES_DE_PASSAGE, type PassageDeVille } from "../passages";
import { CONDUITES, GENRES_DE_PUISSANCE, placeDeLaMagie, type PlaceDeLaMagie, type PuissancePresente, type TerreMarqueePresente } from "../puissances";
import { CLES_DE_TRACES, CRISES, type TracePresente } from "../reponses";
import { LIBRE, PART_ORDINAIRE } from "../vice";
import { POLITIQUES_DES_LANGUES, type Parler, type ParlersDeVille } from "../parlers";
import { LIGUES } from "../corps";
import { SORTS_PAR_VILLE, TROUVAILLES_PAR_VILLE, type SortDuMonde, type SortsDeVille } from "../sortsDeLaVille";

/** V4-338 — ce que la page garde de l'envers de sa ville : la garde payée, les rafles récentes ; rien d'autre, le reste se déduit. */
function ombreDuResume(shadows: readonly (readonly [string, number, string[]])[], siteId: string, maitre: string | null): { graft?: number; raided?: string[] } {
  const graft = shadows.find(([id]) => id === maitre)?.[1] ?? 0;
  const raided = shadows.find(([id]) => id === siteId)?.[2] ?? [];
  return { ...(graft > 0 ? { graft } : {}), ...(raided.length > 0 ? { raided } : {}) };
}

/**
 * V3.2-195 (spec §7.5, lignes directrices) — la porte d'entrée du présent :
 * ce que le jeu lit d'une ville que l'histoire a laissée. Les consommateurs
 * (prix, occupants, météo, événements, rumeurs) passent par `presentDe` et
 * n'ouvrent jamais le résumé eux-mêmes. Un monde sans histoire, ou dont le
 * résumé précède ce ticket, rend `null` : chaque consommateur garde alors son
 * comportement d'avant.
 */

export interface PresentDeVille {
  /** La famine en cours (`fin` nulle) ou finie depuis moins de deux ans ; `source` : l'événement. */
  famine: { depuis: number; fin: number | null; force: number; source: string } | null;
  /** L'épidémie en cours ou finie depuis moins de cinq ans. */
  epidemie: { depuis: number; fin: number | null; source: string } | null;
  /** Les réfugiés arrivés depuis dix ans, en personnes. */
  refugies: number;
  /** La stabilité de l'État qui tient la ville (0 à 1), `null` pour une ville libre. */
  stabilite: number | null;
  /** La guerre que mène l'État de la ville (événement), `null` en paix. */
  guerre: string | null;
  /** Les peuples de la ville au présent, `[peuple, part]`, dès 5 %. */
  peuples: ReadonlyArray<readonly [string, number]>;
  /** L'écart de température du présent, global plus celui de la région, en °C. */
  ecartClimatC: number;
  /** Une sécheresse dure dans la région. */
  secheresse: boolean;
  /** V4-35 — les mœurs de la ville ; `null` pour une histoire plus ancienne. */
  moeurs: Mores | null;
  /** V4-49 — ses usages de l'intime ; `null` pour une histoire plus ancienne. */
  intimes: Intimates | null;
  /** V4-270 : les dix-huit valeurs nouvelles, en dixièmes ; `null` dans un résumé qui ne les porte pas. */
  valeurs: Values | null;
  /** V4-215 — ceux qui y viennent à date fixe, ou tant qu'un fléau dure ; `null` pour une histoire plus ancienne. */
  passages: PassageDeVille[] | null;
  /** V4-216 — les bandes qui tiennent une de ses routes ; `null` pour une histoire plus ancienne. */
  bandes: BandeDeVille[] | null;
  /** V4-32 — de quels peuples descendent ses gens ; `null` pour une histoire plus ancienne. */
  lignees: NonNullable<SettlementHistoryPresent["ancestry"]> | null;
  /** V4-36 — ses traces des crises passées ; `null` pour une histoire plus ancienne. */
  traces: TracePresente[] | null;
  /** V4-37 — la langue de son peuple le plus nombreux ; `null` pour une histoire plus ancienne. */
  langue: Langue | null;
  /** V4-40 — sa terre a cédé et ne s'est pas remise ; `null` sinon. */
  terre: { nature: NatureDeRuine; depuis: number } | null;
  /** V4-50 — ce que la violence y a marqué, la marque la plus vive d'abord ; vide sans marque ou pour une histoire plus ancienne. */
  marques: MarqueDeViolence[];
  /** V4-52 — les courants qu'on y suit, le premier d'abord ; vide pour une histoire plus ancienne. */
  fois: FoiDeVille[];
  /** V4-48 — la monnaie de l'État de la ville a perdu de sa valeur : le niveau des prix (plus de 1) et l'événement d'où il vient. `null` : bonne monnaie. */
  monnaie: { prix: number; source: string } | null;
  /** V4-219 — la servitude : la loi de son État, les gens tenus, le marché ; `null` pour une histoire plus ancienne. */
  servitude: ServitudePresente | null;
  /** V4-39 — ses classes et ses institutions ; `null` pour une histoire plus ancienne. */
  societe: SocietePresente | null;
  /** V4-87 — ce que son État règle du commerce ; vide quand il est libre. */
  politiques: PolitiqueDuLieu[];
  /** V4-42 — la puissance qui la tient, la place qu'y a la magie, et sa terre maudite ou sacrée ; `null` sans rien de tel, ou pour une histoire plus ancienne. */
  puissance: PuissancePresente | null;
  magie: PlaceDeLaMagie | null;
  marqueDeLaTerre: TerreMarqueePresente | null;
  /** V4-44 — le trône dont elle dépend ; `null` pour une ville libre ou une histoire plus ancienne. */
  trone: Trone | null;
  /** V4-277 — le régime de son État et ce qu'on conteste ici ; `null` au réglage « simple ». */
  politique: PolitiquePresente | null;
  /** V4-279 — les pactes de son État et les corps qu'on y trouve ; `null` au réglage « simple », ou quand rien ne la lie à personne. */
  diplomatie: DiplomatiePresente | null;
  /** V4-328 — ce qui décide de ses maisons et que la page ne sait pas trouver ; `null` dans un monde où la parenté est restée simple. */
  parente: FaitsDeParente | null;
  /** V4-349 — ce qui fixe ici le prix des services ; `null` au réglage « simple ». */
  services: NonNullable<SettlementHistoryPresent["services"]> | null;
  /** V4-342 — ce que son État prend, qui porte ses armes, ce qu'il paie ; `null` au réglage « simple », et pour une ville libre. */
  finances: FinancesDeVille | null;
  /** V4-334 — comment on y travaille ; `null` au réglage « simple ». */
  travail: SecteurPresent[] | null;
  /** V4-337 — la règle de l'envers vaut dans ce monde (`envers.ts`). */
  ombre: { graft?: number; raided?: string[] } | null;
  /** V4-344 — le réglage `savoirs` vit dans ce monde. */
  savoirsVivants: boolean;
  /** V5-38 — les sorts qu'on y tient ; `null` : aucun, ou un monde sans catalogue. */
  sorts: SortsDeVille | null;
  /** V4-346 — le réglage `parole` vit dans ce monde. */
  paroleVivante: boolean;
  /** V5-80 — le réglage `fois` vit dans ce monde. */
  foisJugees: boolean;
  /** V4-271 — le réglage `coutumes` vit dans ce monde. */
  coutumesVivantes: boolean;
  /** V4-375 — les langues qu'on entend ici ; `null` : tout le monde se comprend. */
  parlers: ParlersDeVille | null;
  /** V4-217 — les parts de ceux qui consomment et des commerces du vice (0 à 0,4), et le statut légal de chaque commerce de l'ombre (`COMMERCES_DE_L_OMBRE`) ; `null` pour une histoire plus ancienne. */
  vice: { consommateurs: number; poids: number; statuts: readonly number[] } | null;
}

/** V4-36 — les traces d'une ville relues du résumé ; `null` pour une histoire plus ancienne, vide pour une ville qui n'en a pas. */
export function tracesDuResume(resume: HistorySummary | undefined, siteId: string | undefined): TracePresente[] | null {
  const toutes = resume?.present?.traces;
  if (!toutes) return null;
  return (toutes.find((t) => t[0] === siteId)?.[1] ?? []).map(([trace, since, crise, ailleurs]) => ({ key: CLES_DE_TRACES[trace], since, crisis: CRISES[crise], borrowed: ailleurs === 1 }));
}

/** V4-50 — les marques d'une ville relues du résumé, l'État nommé. */
export function marquesDuResume(resume: HistorySummary | undefined, siteId: string | undefined): MarqueDeViolence[] {
  const siennes = resume?.present?.scars?.find((s) => s[0] === siteId)?.[1] ?? [];
  return siennes.map(([year, forme, force, etat, people]) => ({ form: FORMES_DE_MARQUE[forme]!, year, force, by: resume!.states.find((s) => s[0] === etat)?.[1] ?? null, people }));
}

/** V4-219 — la servitude d'une ville relue du résumé ; une ville libre n'a pas de prince pour en décider : on y ferme les yeux. */
export function servitudeDuResume(resume: HistorySummary | undefined, siteId: string, stateId: string | null): ServitudePresente | null {
  const b = resume?.present?.bondage;
  if (!b) return null;
  const ici = b.towns.find((t) => t[0] === siteId);
  return {
    law: b.laws.find((l) => l[0] === stateId)?.[1] ?? FORMES_DE_SERVITUDE.map(() => TOLEREE),
    share: ici?.[1] ?? 0,
    origin: resume.states.find((s) => s[0] === ici?.[2])?.[1] ?? null,
    market: MARCHES_AUX_CAPTIFS[ici?.[3] ?? 0]!,
  };
}

/** V4-39 — la société d'une ville relue du résumé. */
export function societeDuResume(resume: HistorySummary | undefined, siteId: string): SocietePresente | null {
  const ici = resume?.present?.societies?.find((s) => s[0] === siteId);
  return ici ? { classes: ici[1], institutions: ici[2].map(([rang, since, force, origine, statut]) => ({ key: CLES_D_INSTITUTIONS[rang]!, since, force, origin: ORIGINES_D_INSTITUTION[origine]!, ...(statut !== undefined ? { status: STATUTS_DE_GUILDE[statut]! } : {}) })), ...(ici[3] ? { guild_hidden: true as const } : {}) } : null;
}

/** V4-52 — ce que pratique une ville, relu du résumé. */
export function foisDuResume(resume: HistorySummary | undefined, siteId: string | undefined): FoiDeVille[] {
  const siennes = resume?.present?.faiths?.find((f) => f[0] === siteId)?.[1] ?? [];
  return siennes.flatMap(([rang, share, statut]) => {
    const c = resume!.present!.creeds?.[rang];
    return c ? [{ id: c[0], name: c[1], family: c[2], share, status: STATUTS_DE_FOI[statut]!, ways: c[3].map((x) => CLES_D_ECARTS[x]!), ...(resume!.present!.doctrines?.[rang] ? { doctrine: resume!.present!.doctrines[rang] } : {}) }] : [];
  });
}

/** V4-42 — la puissance qui tient cette ville ; celle qui y siège d'abord. */
export function puissanceDuResume(resume: HistorySummary | undefined, siteId: string | undefined): PuissancePresente | null {
  const siennes = (resume?.present?.powers ?? []).filter((p) => p[0] === siteId || (siteId !== undefined && p[5].includes(siteId)));
  const p = siennes.find((x) => x[0] === siteId) ?? siennes[0];
  if (!p) return null;
  const kind = GENRES_DE_PUISSANCE[p[1]]!;
  return { kind, name: p[4], conduct: CONDUITES[p[2]]!, since: p[3], seat: p[0] === siteId, source: `power_rise:${p[3]}:${p[0]}:${kind}` };
}

/** V5-35 — toutes les puissances du présent, avec les villes qu'elles tiennent, leur siège compris. */
export function puissancesDuResume(resume: HistorySummary | undefined): (PuissancePresente & { tient: string[] })[] {
  return (resume?.present?.powers ?? []).map((p) => {
    const kind = GENRES_DE_PUISSANCE[p[1]]!;
    return { kind, name: p[4], conduct: CONDUITES[p[2]]!, since: p[3], seat: true, source: `power_rise:${p[3]}:${p[0]}:${kind}`, tient: [...new Set([p[0], ...p[5]])] };
  });
}

/** V4-42 — la magie d'une ville, de 0 à 1 ; `undefined` pour une histoire plus ancienne. */
export function magieDuResume(resume: Pick<HistorySummary, "present"> | undefined, siteId: string): number | undefined {
  const toutes = resume?.present?.magic;
  return toutes === undefined ? undefined : (toutes.find((m) => m[0] === siteId)?.[1] ?? 0) / 10;
}

/** V4-42 — la terre maudite ou sacrée d'une ville ou d'une ruine. */
export function terreMarqueeDuResume(resume: HistorySummary | undefined, siteId: string | undefined): TerreMarqueePresente | null {
  const t = resume?.present?.hallows?.find((h) => h[0] === siteId);
  return t ? { sacred: t[1] === 1, since: t[2] } : null;
}

/** V4-37 — la langue du peuple le plus nombreux de cette liste. */
function langueDesPeuples(resume: HistorySummary, peuples: ReadonlyArray<readonly [string, number]>): Langue | null {
  const premier = [...peuples].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
  return resume.tongues?.find(([id]) => id === premier)?.[1] ?? null;
}

/** V4-44 — le trône d'un État au présent. */
export function troneDuResume(resume: HistorySummary | undefined, stateId: string | null | undefined): Trone | null {
  const t = resume?.present?.thrones?.find((x) => x[0] === stateId);
  if (!t) return null;
  const [id, loi, qui, trouble] = t;
  const kind = trouble?.[0] === 1 ? ("crisis" as const) : ("regency" as const);
  return {
    law: LOIS_DE_SUCCESSION[loi]!,
    heirs: ELIGIBLES[qui]!,
    ...(trouble ? { trouble: { kind, since: trouble[1], reason: RAISONS_DE_CRISE[trouble[2]] ?? null, source: `succession:${trouble[1]}:${id}:${kind}` } } : {}),
  };
}

/** V4-277 — le régime d'un État au présent, et ce qu'on conteste dans la ville `siteId` (partout chez lui sans elle), le plus haut degré d'abord. */
export function politiqueDuResume(resume: Pick<HistorySummary, "present"> | undefined, stateId: string | null | undefined, siteId?: string): PolitiquePresente | null {
  const r = resume?.present?.regimes?.find((x) => x[0] === stateId);
  if (!r) return null;
  const contests = r[3].filter((c) => siteId === undefined || c[0] === siteId).sort((a, b) => b[4] - a[4] || a[5] - b[5]).map(([, group, name, law, degree, since]) => ({ group, name, law, degree, since }));
  return { axes: r[1], ...(r[2].length > 0 ? { vestiges: r[2] } : {}), ...(contests.length > 0 ? { contests } : {}) };
}

/** V4-279 — les pactes de l'État de cette ville, les plus vieux d'abord, et les corps qui y siègent, y tiennent une maison ou dont son État est. */
export function diplomatieDuResume(resume: HistorySummary | undefined, siteId: string): DiplomatiePresente | null {
  const p = resume?.present;
  if (!resume || !p || (!p.pacts && !p.bodies && !p.supplies)) return null;
  const nomme = (id: string) => ({ id, name: resume.states.find((s) => s[0] === id)?.[1] ?? id });
  const brut = resume.towns.find((t) => t[0] === siteId);
  const maitre = (brut && villeDuResume(brut).masters.at(-1)?.[1]) ?? null;
  const pacts: DiplomatiePresente["pacts"] = [
    ...(p.pacts ?? []).map(([pact, etats, contre, since]) => ({ pact, etats, contre, since, family: undefined })),
    ...(p.supplies ?? []).map(([family, acheteur, vendeur, , since]) => ({ pact: "supply" as const, etats: [acheteur, vendeur], contre: null, since, family })),
  ]
    .filter((x) => maitre !== null && x.etats.includes(maitre))
    .sort((a, b) => a.since - b.since)
    .slice(0, PACTES_PAR_VILLE)
    .map((x) => ({ pact: x.pact, states: x.etats.map(nomme), against: x.contre === null ? null : nomme(x.contre).name, since: x.since, ...(x.family ? { family: x.family } : {}) }));
  const bodies: DiplomatiePresente["bodies"] = (p.bodies ?? []).flatMap(([body, siege, maisons, since, , etats, nom]) => {
    const role = siege === siteId ? "seat" : maisons.includes(siteId) ? "house" : maitre !== null && etats.includes(maitre) && LIGUES.has(body) ? "realm" : null;
    return role === null || nom === undefined ? [] : [{ body, seat: { id: siege, name: nom }, since, role, ...(etats.length > 0 ? { states: etats.map(nomme) } : {}) } as const];
  });
  if (pacts.length + bodies.length === 0) return null;
  return { year: resume.presentYear, state: maitre === null ? null : nomme(maitre), ...(capitaleDuMaitre(resume, siteId)?.capitalSiteId === siteId ? { capital: true as const } : {}), pacts, bodies };
}
const PACTES_PAR_VILLE = 16;

/** V4-270 — les valeurs nouvelles d'une ville : celles de la capitale de son État, et ce qui s'en écarte chez elle. */
export function valeursDeLaVilleAuResume(values: NonNullable<HistorySummary["present"]>["values"], siteId: string, maitre: string | null): Values | null {
  if (!values) return null;
  const base = [...(values.states.find((e) => e[0] === maitre)?.[1] ?? new Array<number>(NB_NOUVELLES_VALEURS).fill(0))];
  for (const [a, x] of values.towns.find((t) => t[0] === siteId)?.[1] ?? []) base[a] = x;
  return base;
}

/** V4-325 — l'État qui tient la ville au présent, et sa capitale d'aujourd'hui, d'où partent les nouvelles du trône ; `null` hors de tout État. */
export function capitaleDuMaitre(resume: HistorySummary | null | undefined, siteId: string): { stateId: string; capitalSiteId: string } | null {
  const brut = resume?.towns.find((t) => t[0] === siteId);
  const maitre = brut ? villeDuResume(brut).masters.at(-1)?.[1] : undefined;
  const etat = maitre ? resume!.states.map(etatDuResume).find((e) => e.stateId === maitre && e.endYear === null) : undefined;
  const capitale = etat?.capitals.at(-1)?.[1];
  return etat && capitale ? { stateId: etat.stateId, capitalSiteId: capitale } : null;
}

/** V4-87 — les édits en vigueur d'un État au présent. */
export function editsDuResume(resume: HistorySummary | undefined, stateId: string | null | undefined): PolitiqueDuLieu[] {
  return (resume?.present?.edicts ?? []).flatMap(([etat, politique, famille, since]) => (etat === stateId ? [{ policy: POLITIQUES[politique]!, family: FAMILLES_DE_DENREES[famille]!, since }] : []));
}

/** `regionId` : la région de la ville sur la carte (à défaut, la ville elle-même, comme la simulation). */
export function presentDe(siteId: string, resume: HistorySummary | undefined, regionId?: string): PresentDeVille | null {
  const present = resume?.present;
  if (!resume || !present) return null;
  const brut = resume.towns.find((t) => t[0] === siteId);
  const ville = brut ? villeDuResume(brut) : null;
  const touchee = present.towns.find((t) => t[0] === siteId);
  const maitre = ville?.masters[ville.masters.length - 1]?.[1] ?? null;
  const etat = maitre !== null ? present.states.find((s) => s[0] === maitre) : undefined;
  const monnaie = maitre !== null ? present.money?.find((m) => m[0] === maitre) : undefined;
  const region = present.regions.find((r) => r[0] === (regionId ?? siteId));
  const famine = touchee?.[1] ?? null;
  const epidemie = touchee?.[2] ?? null;
  const magie = magieDuResume(resume, siteId);
  const terre = present.land?.find((t) => t[0] === siteId);
  return {
    famine: famine ? { depuis: famine[0], fin: famine[1], force: famine[2], source: famine[3] } : null,
    epidemie: epidemie ? { depuis: epidemie[0], fin: epidemie[1], source: epidemie[2] } : null,
    refugies: touchee?.[3] ?? 0,
    stabilite: etat?.[1] ?? null,
    guerre: etat?.[2] ?? null,
    peuples: ville?.peoples ?? [],
    ecartClimatC: Math.round((resume.climate.globalAnomalyC + (region?.[1] ?? 0)) * 100) / 100,
    secheresse: region?.[2] === 1,
    moeurs: present.mores?.towns.find((t) => t[0] === siteId)?.[1] ?? null,
    intimes: present.intimates?.find((t) => t[0] === siteId)?.[1] ?? null,
    valeurs: valeursDeLaVilleAuResume(present.values, siteId, maitre),
    passages: present.passages?.filter((p) => p[1] === siteId).map(([genre, , weeks, from]) => ({ genre: GENRES_DE_PASSAGE[genre], weeks, from })) ?? null,
    bandes: present.bands ? bandesDeLaVille(siteId, present.bands) : null,
    lignees: ligneesDe(siteId, present.ancestry),
    traces: tracesDuResume(resume, siteId),
    langue: langueDesPeuples(resume, ville?.peoples ?? []),
    terre: terre ? { nature: NATURES_DE_RUINE[terre[1]], depuis: terre[2] } : null,
    puissance: puissanceDuResume(resume, siteId),
    magie: magie === undefined ? null : placeDeLaMagie(magie),
    marqueDeLaTerre: terreMarqueeDuResume(resume, siteId),
    trone: troneDuResume(resume, maitre),
    politique: politiqueDuResume(resume, maitre, siteId),
    diplomatie: diplomatieDuResume(resume, siteId),
    servitude: servitudeDuResume(resume, siteId, maitre),
    societe: societeDuResume(resume, siteId),
    marques: marquesDuResume(resume, siteId),
    politiques: editsDuResume(resume, maitre),
    fois: foisDuResume(resume, siteId),
    monnaie: monnaie ? { prix: monnaie[1], source: monnaie[2] } : null,
    parente: parenteDuResume(present.kinship, siteId, present.rites),
    services: servicesDuResume(present.services, siteId),
    finances: financesDuResume(present.finances, siteId, maitre),
    travail: travailDuResume(present.labour, siteId),
    ombre: present.shadow === 1 ? ombreDuResume(present.shadows ?? [], siteId, maitre) : null,
    savoirsVivants: present.knowledge === 1,
    sorts: sortsDuResume(present.spells, siteId),
    paroleVivante: present.speech === 1,
    foisJugees: present.worship === 1,
    coutumesVivantes: present.customs === 1,
    parlers: parlersDuResume(resume, siteId, regionId ?? siteId, maitre, ville?.peoples ?? []),
    vice: present.vice ? viceDe(present.vice, siteId, maitre) : null,
  };
}

function servicesDuResume(villes: NonNullable<HistorySummary["present"]>["services"], siteId: string): PresentDeVille["services"] {
  if (!villes) return null;
  const [, wealth, food, labour, skilled, murs] = villes.find((v) => v[0] === siteId) ?? [siteId, 100, 100, 100, 100];
  return { wealth: wealth / 100, food: food / 100, labour: labour / 100, skilled: skilled / 100, ...(murs ? { walls: murs === 1 ? ("commons" as const) : ("crown" as const) } : {}) };
}

function travailDuResume(villes: NonNullable<HistorySummary["present"]>["labour"], siteId: string): SecteurPresent[] | null {
  if (!villes) return null;
  return [...(villes.find((v) => v[0] === siteId)?.[1] ?? "").matchAll(/(\d)(\d)(\d)(\d)(\d)/g)].map(([, s, o, b, w, e]) => ({ sector: SECTEURS[Number(s)]!, owner: OWNERS[Number(o)]!, bond: BONDS[Number(b)]!, wage_setter: WAGE_SETTERS[Number(w)]!, entry: ENTRIES[Number(e)]! }));
}

function financesDuResume(f: NonNullable<HistorySummary["present"]>["finances"], siteId: string, maitre: string | null): FinancesDeVille | null {
  const etat = f?.states.find((s) => s[0] === maitre);
  if (!f || !etat) return null;
  const [, assiette, forme, percepteur, levee, commande, payes, coupes, sansSolde] = etat;
  const base = ASSIETTES[assiette]!;
  return {
    base: base === "land_tenancy" ? "land" : base,
    ...(base === "land_tenancy" ? { tenancy: true as const } : {}),
    form: TAX_FORMS[forme]!,
    collector: COLLECTORS[percepteur]!,
    levy: LEVIES[levee]!,
    command: COMMANDS[commande]!,
    funded: payes.map((p) => POSTES[p]!),
    ...(coupes.length > 0 ? { cut: coupes.map((p) => POSTES[p]!) } : {}),
    ...(sansSolde ? { unpaid: true as const } : {}),
    ...(f.garrisons.includes(siteId) ? { garrison: true as const } : {}),
  };
}

/** Une ville que le résumé ne nomme pas vit le cas ordinaire : aucun fait. */
function parenteDuResume(villes: NonNullable<HistorySummary["present"]>["kinship"], siteId: string, rites?: FaitsDeParente["rites"]): FaitsDeParente | null {
  if (!villes) return null;
  const [, terre, auLoin, faim, possedants] = villes.find((v) => v[0] === siteId) ?? [siteId, 0, 0, 0];
  return {
    ...(terre === 0 ? {} : { land: terre === 1 ? ("short" as const) : ("ample" as const) }),
    ...(auLoin ? { away: true as const } : {}),
    ...(faim ? { hungry: true as const } : {}),
    ...(possedants !== undefined ? { owners: possedants } : {}),
    ...(rites ? { rites } : {}),
  };
}

/** Une ville que le résumé ne nomme pas est ordinaire ; une ville sans maître laisse tout libre. */
function viceDe(v: NonNullable<NonNullable<HistorySummary["present"]>["vice"]>, siteId: string, maitre: string | null): NonNullable<PresentDeVille["vice"]> {
  const ville = v.towns.find((t) => t[0] === siteId);
  const etat = maitre !== null ? v.states.find((s) => s[0] === maitre) : undefined;
  return {
    consommateurs: ville ? ville[1] / 100 : PART_ORDINAIRE.consommateurs,
    poids: ville ? ville[2] / 100 : PART_ORDINAIRE.vice,
    statuts: etat?.[1] ?? [LIBRE, LIBRE, LIBRE, LIBRE],
  };
}

/** V4-382 — la part de chaque langue du groupe dans cette ville, en dixièmes. */
function partsDuGroupe([langues, villes, parts]: NonNullable<NonNullable<NonNullable<HistorySummary["present"]>["languages"]>["towns"]>[number], siteId: string): { shares?: number[] } {
  if (langues.length === 1) return { shares: [10] };
  const debut = villes.indexOf(siteId) * langues.length;
  const siennes = (parts ?? "").slice(debut, debut + langues.length);
  return siennes.length === langues.length ? { shares: [...siennes].map(Number) } : {};
}

/** V4-375 — les langues d'une ville : celles de ses gens (V4-380 : ce que l'histoire en dit ; sinon celles de ses peuples, le plus nombreux d'abord), du commerce de sa région, de son trône et de sa foi. */
export function parlersDuResume(resume: HistorySummary, siteId: string, regionId: string, maitre: string | null, peoples: readonly (readonly [string, number])[]): ParlersDeVille | null {
  const l = resume.present?.languages;
  if (!l) return null;
  const parRang = (k: number | undefined): Parler | undefined => {
    const p = k === undefined ? undefined : l.peoples[k];
    return p && { key: p[0], name: p[1], ...(p[2] === null ? {} : { from: p[2] }), ...(p[3] ? { mix: p[3] } : {}), ...(typeof p[4] === "number" ? { dead: p[4] } : {}) };
  };
  const deCle = <T extends string>(liste: readonly (readonly [T, number])[], cle: string | null | undefined) => parRang(liste.find((x) => x[0] === cle)?.[1]);
  const groupe = l.towns?.find(([, villes]) => villes.includes(siteId)) ?? l.towns?.find(([, villes]) => villes.length === 0);
  const duFoyer = l.towns ? (groupe?.[0] ?? []) : [...peoples].sort((a, b) => b[1] - a[1]).map(([id]) => l.peoples.findIndex((p) => p[0] === id));
  const [people, ...others] = duFoyer.flatMap((k) => parRang(k) ?? []);
  if (!people) return null;
  const foi = resume.present?.faiths?.find((f) => f[0] === siteId)?.[1][0];
  const [trade, court, cult] = [deCle(l.trade, regionId), deCle(l.courts, maitre), deCle(l.cults, foi && resume.present?.creeds?.[foi[0]]?.[0])];
  const loi = l.laws?.find((x) => x[0] === maitre)?.[1];
  return {
    people,
    ...(loi === undefined ? {} : { policy: POLITIQUES_DES_LANGUES[loi]! }),
    ...(others.length > 0 ? { others: others.slice(0, 6) } : {}),
    ...(groupe ? partsDuGroupe(groupe, siteId) : {}),
    ...(court ? { court } : {}),
    ...(trade ? { trade } : {}),
    ...(cult ? { cult } : {}),
    ...(l.scholarly.length > 0 ? { scholarly: l.scholarly.flatMap(([rule, k]) => {
      const p = parRang(k);
      return p ? [{ rule, key: p.key, ...(p.dead === undefined ? {} : { name: p.name, dead: p.dead }) }] : [];
    }) } : {}),
  };
}

function ligneesDe(siteId: string, a: NonNullable<HistorySummary["present"]>["ancestry"]): PresentDeVille["lignees"] {
  const plat = a?.towns.find((t) => t[0] === siteId)?.[1] ?? [];
  const peoples: NonNullable<PresentDeVille["lignees"]>["peoples"] = [];
  for (let q = 0; q + 1 < plat.length; q += 2) {
    const peuple = a?.peoples[plat[q]];
    if (peuple && plat[q + 1] > 0) peoples.push({ key: peuple[0], share: plat[q + 1], climate: peuple[1] });
  }
  return a && peoples.length > 0 ? { seed: a.seed, peoples } : null;
}

/** V4-79 — ce que l'histoire a laissé de bêtes autour d'une ville : 1, l'ordinaire du pays. */
export interface NatureDuPresent {
  gibier: number;
  predateurs: number;
}

/** `null` : comme à l'ordinaire, ou une histoire plus ancienne. */
/** V4-327 — la terre à bout d'une ville au présent de l'histoire (`present.land`) ; `null` : elle tient, ou l'histoire n'en dit rien. */
export function terreDuPresent(resume: Pick<HistorySummary, "present"> | undefined, siteId: string): NatureDeRuine | null {
  const t = resume?.present?.land?.find((x) => x[0] === siteId);
  return t ? (NATURES_DE_RUINE[t[1]] ?? null) : null;
}

export function natureDuPresent(resume: Pick<HistorySummary, "present"> | undefined, siteId: string): NatureDuPresent | null {
  const n = resume?.present?.nature?.find((t) => t[0] === siteId);
  return n ? { gibier: n[1] / 10, predateurs: n[2] / 10 } : null;
}

/** Le résumé après le rattrapage d'une ville (V3.2-201) : seule sa ligne change. */
export function avecLaNatureDe(resume: HistorySummary, siteId: string, nature: readonly [number, number] | null): HistorySummary {
  if (!resume.present) return resume;
  const autres = (resume.present.nature ?? []).filter((t) => t[0] !== siteId);
  return { ...resume, present: { ...resume.present, nature: nature ? [...autres, [siteId, nature[0], nature[1]]] : autres } };
}

export const FAMINE_PRIX_MIN = 1.15;
export const FAMINE_PRIX_MAX = 2;

/**
 * Ce qu'une famine fait au prix de ce qui se mange et se boit : 1 + sa force,
 * de 1,15 à 2 ; la moitié de la hausse quand elle est finie depuis peu ; 1
 * sans histoire ni famine. V4-85 : un plancher sous le facteur de l'abondance
 * (`src/core/economie/prix.ts`), qui compte déjà la famine et la guerre.
 */
export function facteurDeFamine(present: PresentDeVille | null): number {
  if (!present?.famine) return 1;
  const pleine = Math.min(FAMINE_PRIX_MAX, Math.max(FAMINE_PRIX_MIN, 1 + present.famine.force));
  return present.famine.fin === null ? pleine : 1 + (pleine - 1) / 2;
}

/** Ce que le bloc Ville garde du présent (sans les peuples ni le climat, déjà recopiés à leur place). */
export function presentPourLaVille(present: PresentDeVille): SettlementHistoryPresent {
  return {
    stability: present.stabilite,
    famine: present.famine ? { since: present.famine.depuis, end: present.famine.fin, force: present.famine.force, source: present.famine.source } : null,
    epidemic: present.epidemie ? { since: present.epidemie.depuis, end: present.epidemie.fin, source: present.epidemie.source } : null,
    refugees: present.refugies,
    war: present.guerre,
    ...(present.moeurs ? { mores: present.moeurs } : {}),
    ...(present.intimes ? { intimates: present.intimes } : {}),
    ...(present.valeurs ? { values: present.valeurs } : {}),
    ...(present.passages ? { passages: present.passages } : {}),
    ...(present.bandes ? { bands: present.bandes } : {}),
    ...(present.lignees ? { ancestry: present.lignees } : {}),
    ...(present.traces && present.traces.length > 0 ? { traces: present.traces } : {}),
    ...(present.langue ? { tongue: present.langue } : {}),
    ...(present.terre ? { land: { nature: present.terre.nature, since: present.terre.depuis } } : {}),
    ...(present.trone ? { throne: present.trone } : {}),
    ...(present.politique ? { politics: present.politique } : {}),
    ...(present.diplomatie ? { diplomacy: present.diplomatie } : {}),
    ...(present.servitude ? { bondage: present.servitude } : {}),
    ...(present.societe ? { society: present.societe } : {}),
    ...(present.politiques.length > 0 ? { edicts: present.politiques } : {}),
    ...(present.marques.length > 0 ? { scars: present.marques } : {}),
    ...(present.fois.length > 0 ? { faiths: present.fois } : {}),
    ...(present.puissance ? { power: present.puissance } : {}),
    ...(present.magie ? { magic: present.magie } : {}),
    ...(present.marqueDeLaTerre ? { hallow: present.marqueDeLaTerre } : {}),
    ...(present.parente ? { kinship: present.parente } : {}),
    ...(present.services ? { services: present.services } : {}),
    ...(present.finances ? { finances: present.finances } : {}),
    ...(present.travail ? { labour: present.travail } : {}),
    ...(present.ombre ? { shadow: present.ombre } : {}),
    ...(present.savoirsVivants ? { knowledge: 1 as const } : {}),
    ...(present.sorts ? { spells: present.sorts } : {}),
    ...(present.paroleVivante ? { speech: 1 as const } : {}),
    ...(present.foisJugees ? { worship: 1 as const } : {}),
    ...(present.coutumesVivantes ? { customs: 1 as const } : {}),
    ...(present.parlers ? { languages: present.parlers } : {}),
    ...(present.vice ? { vice: { users: present.vice.consommateurs, weight: present.vice.poids, laws: [...present.vice.statuts] } } : {}),
  };
}

/** V5-38 — ce que cette ville tient, et ses dernières trouvailles. */
function sortsDuResume(s: PresentDuResume["spells"], siteId: string): SortsDeVille | null {
  if (!s) return null;
  const known = (s.towns.find(([id]) => id === siteId)?.[1] ?? []).flatMap((n): SortDuMonde[] => (s.found[n] ? [[s.found[n][0], s.found[n][1], s.found[n][2]]] : []));
  const found = s.found.filter((f) => f[4] === siteId).slice(-TROUVAILLES_PAR_VILLE).map(([, nom, , annee, , qui]): [string, number, string] => [nom, annee, qui]);
  return known.length + found.length > 0 ? { known: known.slice(0, SORTS_PAR_VILLE), ...(found.length > 0 ? { found } : {}) } : null;
}

/** V4-216 — les bandes dont cette ville entend parler : la sienne, et celles qui tiennent une route jusqu'à elle. */
function bandesDeLaVille(siteId: string, bandes: NonNullable<PresentDuResume["bands"]>): BandeDeVille[] {
  return bandes
    .filter(([, , , origine, , , vers]) => origine === siteId || vers.some(([id]) => id === siteId))
    .slice(0, BANDES_PAR_VILLE)
    .map(([id, genre, cause, , effectif, chefs, vers, ville]) => ({ id, genre: GENRES_DE_BANDE[genre], cause: CAUSES_DE_BANDE[cause], effectif, chefs, ville, vers: vers.map(([, nom]) => nom) }));
}
const BANDES_PAR_VILLE = 16;

type PresentDuResume = NonNullable<HistorySummary["present"]>;
type VilleAuPresent = PresentDuResume["towns"][number];

/**
 * V4-220 (§13.8) — le résumé après le rattrapage d'UNE ville : sa famine, son
 * épidémie et ceux qui y viennent (`frais`, le présent recalculé sur son état), rien d'autre.
 * Un malheur en cours qui n'y est plus vient de finir. `null` : rien n'a changé.
 */
export function resumeApresLeRattrapage(resume: HistorySummary, siteId: string, frais: PresentDuResume, annee: number): HistorySummary | null {
  const present = resume.present;
  if (!present) return null;
  const avant = present.towns.find((t) => t[0] === siteId) ?? ([siteId, null, null, 0] as VilleAuPresent);
  const neuf = frais.towns.find((t) => t[0] === siteId);
  const famine: VilleAuPresent[1] = neuf?.[1] ?? (avant[1] && avant[1][1] === null ? [avant[1][0], annee, avant[1][2], avant[1][3]] : avant[1]);
  const epidemie: VilleAuPresent[2] = neuf?.[2] ?? (avant[2] && avant[2][1] === null ? [avant[2][0], annee, avant[2][2]] : avant[2]);
  const apres: VilleAuPresent = [siteId, famine, epidemie, avant[3]];
  const ici = (p: PresentDuResume["passages"]) => (p ?? []).filter((x) => x[1] === siteId);
  const passages = frais.passages && present.passages ? [...present.passages.filter((x) => x[1] !== siteId), ...ici(frais.passages)] : present.passages;
  if (JSON.stringify(apres) === JSON.stringify(avant) && JSON.stringify(ici(passages)) === JSON.stringify(ici(present.passages))) return null;
  return { ...resume, present: { ...present, ...(passages ? { passages } : {}), towns: [...present.towns.filter((t) => t[0] !== siteId), apres] } };
}
