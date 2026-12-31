import { lireLeChangementDeLangue, type LigneDeVie } from "@/src/i18n/languesFr";
import type { HistorySummary } from "../../schemas/blocks/historySummary";
import type { LanguageBlockData } from "../../schemas/blocks/language";
import type { TimelineEntry } from "../../schemas/blocks/timeline";
import { ESPECE_DE_LA_LANGUE, estUneLangueDesRegles } from "../../rules/languesDesRegles";
import { FORCES_DE_LANGUE, parlersDIci, type ForceDeLangue, type Parler, type ParlersDeVille } from "../parlers";

/**
 * V4-382 (`specs/societes.md` §1.10 sexies) — ce que la page d'une langue peut
 * dire au personnage. Trois bornes, posées ici avant tout envoi (règle 5) : les
 * villes sont celles où il l'a entendue ; ses mères et ses filles ne se nomment
 * que s'il les a entendues aussi ; dans son histoire, une autre langue qu'il
 * n'a jamais entendue reste « une autre langue ». Module PUR.
 */

/** Ce qu'elle est dans une ville, hors des foyers. */
export const ROLES_DE_LANGUE = ["trade", "court", "cult"] as const;
export type RoleDeLangue = (typeof ROLES_DE_LANGUE)[number];

export interface LangueDansUneVille {
  /** La part des gens qui la parlent chez eux, en dixièmes ; `null` : personne, ou on ne le sait pas. */
  part: number | null;
  /** La première des foyers de cette ville. */
  premiere: boolean;
  roles: RoleDeLangue[];
  /** V4-425 : la loi d'ici l'interdit, on ne la parle plus que chez soi. */
  interdite?: true;
}

export interface PageDUneLangue {
  /** `null` au cran des règles, et dans un monde sans histoire. */
  force: ForceDeLangue | null;
  /** Au cran des règles : la clé de l'espèce d'où elle vient. */
  espece: string | null;
  /** Une langue née de deux autres en a deux (V4-381). */
  meres: Parler[];
  filles: Parler[];
  /** Par page de ville, dans l'ordre du bloc. */
  villes: { id: string; nom: string; date: string | null; jour: number; /** `null` : on ne l'y entend plus ; absent : on ne sait pas. */ ici?: LangueDansUneVille | null }[];
  /** La plus ancienne d'abord. Sa naissance et sa mort se disent sans leur ville : il ne la connaît peut-être pas. */
  vie: LigneDeVie[];
}

/** Ce que cette langue est dans une ville. `null` : on ne l'y entend plus. */
export function langueDansLaVille(page: ParlersDeVille, cle: string): LangueDansUneVille | null {
  const rang = [page.people, ...(page.others ?? [])].findIndex((x) => x.key === cle);
  const roles = ROLES_DE_LANGUE.filter((r) => page[r]?.key === cle);
  const interdite = page.policy === "forbidden" && page.court !== undefined && page.court.key !== cle;
  return rang < 0 && roles.length === 0 ? null : { part: rang < 0 ? null : (page.shares?.[rang] ?? null), premiere: rang === 0, roles, ...(interdite ? { interdite: true as const } : {}) };
}

export function pageDUneLangue(p: {
  data: LanguageBlockData;
  /** Les langues qui ont déjà leur page. */
  entendues: ReadonlySet<string>;
  /** Les langues de chaque ville, par sa page ; absente : on ne sait plus. */
  parVille: ReadonlyMap<string, ParlersDeVille>;
  /** L'emplacement de chaque ville sur la carte, par sa page. */
  siteDeLaPage: ReadonlyMap<string, string>;
  resume: HistorySummary | undefined;
  frise: readonly Pick<TimelineEntry, "id" | "date" | "summary">[];
}): PageDUneLangue {
  const { data } = p;
  const villes = data.heard.flatMap((h) => (h.place.kind === "entity" ? [{ id: h.place.id, nom: h.name, date: h.date, jour: h.day }] : [])).map((v) => {
    const page = p.parVille.get(v.id);
    return page ? { ...v, ici: langueDansLaVille(page, data.key) } : v;
  });
  if (estUneLangueDesRegles(data.key)) return { force: null, espece: ESPECE_DE_LA_LANGUE[data.key] ?? null, meres: [], filles: [], villes, vie: [] };

  const l = p.resume?.present?.languages;
  const langues = (l?.peoples ?? []).map(([key, name, from, mix, dead]): Parler => ({ key, name, ...(from === null ? {} : { from }), ...(mix ? { mix } : {}), ...(typeof dead === "number" ? { dead } : {}) }));
  const rang = langues.findIndex((x) => x.key === data.key);
  const connue = (x: Parler | undefined) => (x && p.entendues.has(x.key) ? x : null);
  const parSite = new Map(villes.flatMap((v) => { const site = p.siteDeLaPage.get(v.id); return site ? [[site, v] as const] : []; }));
  const elle = langues[rang];
  const morte = elle?.dead;
  const vie = p.frise.flatMap((e): LigneDeVie[] => {
    const [, nee, cle] = /^history:language_born:(-?\d+):(.+)$/.exec(e.id) ?? [];
    if (cle === data.key) return [{ genre: "nait", annee: Number(nee) }];
    const [, retour, ou, laquelle] = /^history:language_revived:(-?\d+):(.+):(langue:\d+|[^:]+)$/.exec(e.id) ?? [];
    const chez = laquelle === data.key ? parSite.get(ou!) : undefined;
    if (chez) return [{ genre: "revient", annee: Number(retour), ville: chez.nom }];
    const [, annee, site] = /^history:language_shift:(-?\d+):(.+)$/.exec(e.id) ?? [];
    const ville = site === undefined ? undefined : parSite.get(site);
    const lu = ville && lireLeChangementDeLangue(e.summary ?? "", langues);
    if (!lu || (lu.from.key !== data.key && lu.to.key !== data.key)) return [];
    const gagne = lu.to.key === data.key;
    return [{ genre: gagne ? "gagne" : "perd", annee: Number(annee), ville: ville.nom, autre: connue(gagne ? lu.from : lu.to), raison: lu.reason }];
  });
  return {
    force: rang < 0 || l?.strength?.[rang] === undefined ? null : FORCES_DE_LANGUE[l.strength[rang]!]!,
    espece: null,
    meres: langues.filter((x) => (x.key === elle?.from || x.key === elle?.mix) && p.entendues.has(x.key)),
    filles: langues.filter((x) => (x.from === data.key || x.mix === data.key) && p.entendues.has(x.key)),
    villes,
    vie: [...vie, ...(morte === undefined ? [] : [{ genre: "meurt" as const, annee: morte }])].sort((a, b) => a.annee - b.annee),
  };
}

/** Les langues d'une ville sur sa page, la première des foyers d'abord ; `sues` borne à celles qu'on y a entendues (sans lui : toutes, pour le MJ). */
export function languesDeLaVille(page: ParlersDeVille, sues?: ReadonlySet<string>): { langue: Parler; ici: LangueDansUneVille }[] {
  return parlersDIci(page)
    .filter((x) => !sues || sues.has(x.key))
    .map((langue) => ({ langue, ici: langueDansLaVille(page, langue.key)! }))
    .sort((a, b) => Number(b.ici.premiere) - Number(a.ici.premiere) || (b.ici.part ?? -1) - (a.ici.part ?? -1));
}
