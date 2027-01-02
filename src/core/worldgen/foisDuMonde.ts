import { z } from "zod";
import type { InfoboxBlockData } from "../schemas/blocks/infobox";
import { zHistoryPresent } from "../schemas/blocks/historySummary";
import { CLES_D_ECARTS, direLaFoi, direLesEcarts, STATUTS_DE_FOI } from "./courants";
import { faitsDesFois, type FoiSuivie } from "./doctrine";
import type { FaitsDeFoi } from "./doctrineFaits";
import { zLangue } from "./langue";
import { deriveSeed } from "./seed";
import { zWorldReligion } from "./world";
import { estUneEntreeDeFoi, foiEcrite } from "./lieuxDeCulte";

/**
 * Complément de V4-326 — la foi du personnage, proposée dès sa création. Pur.
 * La page fait foi : le choix s'écrit dans l'entrée « Foi » de l'infobox, que
 * les temples lisent déjà. Aucun autre endroit ne la garde.
 */

/** Une foi qu'on peut choisir : son nom tel que la page l'écrit, combien de villes la pratiquent au grand jour, et ce qu'on y fait. */
export interface FoiProposee {
  nom: string;
  villes: number;
  pratiques: string;
  /** V4-384 : ses écarts et ses faits, d'où se lisent ses dieux, ses dogmes et ses rites. Absents : on n'en sait rien. */
  ways?: string[];
  doctrine?: FaitsDeFoi;
}

const zPresent = zHistoryPresent.pick({ creeds: true, faiths: true, doctrines: true });
const CACHEE = STATUTS_DE_FOI.indexOf("hidden");

/**
 * Les fois du monde, les plus répandues d'abord. Une foi qui n'est pratiquée
 * qu'en cachette n'y est pas : la liste dirait un secret (§25.4) ; qui la
 * connaît l'écrit à la main.
 */
export function foisDuMonde(brut: { creeds?: unknown; faiths?: unknown; doctrines?: unknown } | null, /** V5-34 : avec celles qui se cachent, pour qui en suit une : sa page la nomme déjà. */ p: { cachees?: true } = {}): FoiProposee[] {
  const lu = zPresent.safeParse({ creeds: brut?.creeds ?? undefined, faiths: brut?.faiths ?? undefined, doctrines: brut?.doctrines ?? undefined });
  if (!lu.success) return [];
  const villes = new Map<number, number>();
  for (const [, ici] of lu.data.faiths ?? []) for (const [rang, , statut] of ici) if (statut !== CACHEE) villes.set(rang, (villes.get(rang) ?? 0) + 1);
  return (lu.data.creeds ?? [])
    .flatMap(([, name, family, ecarts], rang) => {
      const n = villes.get(rang) ?? 0;
      if (n === 0 && !p.cachees) return [];
      const ways = ecarts.map((x) => CLES_D_ECARTS[x]!);
      const doctrine = lu.data.doctrines?.[rang];
      return [{ nom: direLaFoi({ name, family }), villes: n, pratiques: direLesEcarts(ways), ways, ...(doctrine ? { doctrine } : {}) }];
    })
    .sort((a, b) => b.villes - a.villes || a.nom.localeCompare(b.nom, "fr"));
}

const zAncien = z.object({
  seed: z.number().int().min(0).max(0xffffffff),
  religions: z.array(zWorldReligion),
  tongues: z.array(z.tuple([z.string(), zLangue])).nullish(),
});
const zPresentAncien = zHistoryPresent.pick({ creeds: true, faiths: true, mores: true, intimates: true, ancestry: true });

/**
 * V4-384 — les doctrines d'un monde dont l'histoire date d'avant ce ticket,
 * déduites de ce qu'il garde déjà. Mêmes dieux que si l'on rejouait l'histoire
 * (tout sort de la même graine) ; manquent la naissance des courants, ce
 * qu'ils tiennent de leur mère, et les valeurs des coutumes « vivantes ». `undefined` : rien à en tirer.
 */
export function doctrinesDAvant(ancien: { seed: unknown; religions: unknown; tongues: unknown; present: Record<string, unknown> } | null): FaitsDeFoi[] | undefined {
  const monde = zAncien.safeParse(ancien);
  const present = zPresentAncien.safeParse(Object.fromEntries(Object.entries(ancien?.present ?? {}).filter(([, v]) => v !== null)));
  if (!monde.success || !present.success || !present.data.creeds) return undefined;
  const { creeds, faiths = [], mores, intimates, ancestry } = present.data;
  const intimes = new Map(intimates ?? []);
  const valeursDe = new Map((mores?.towns ?? []).map(([id, m]) => [id, [...m, ...(intimes.get(id) ?? [0, 0, 0, 0])].map((x) => x / 10)]));
  const villes = creeds.map((): { poids: number; valeurs: number[] }[] => []);
  for (const [id, ici] of faiths) for (const [rang, part] of ici) villes[rang]?.push({ poids: part, valeurs: valeursDe.get(id) ?? [] });
  const idDe = new Map(monde.data.religions.map((r) => [r.name, r.id]));
  return faitsDesFois({
    graine: monde.data.seed,
    religions: monde.data.religions,
    peuples: new Map(ancestry?.peoples ?? []),
    langues: new Map(monde.data.tongues ?? []),
    monde: [...valeursDe.values()].map((valeurs) => ({ poids: 1, valeurs })),
    fois: creeds.map(([id, , famille], k): FoiSuivie => ({ id, racine: (famille !== null ? idDe.get(famille) : undefined) ?? id, born: null, inherited: [], villes: villes[k]! })),
  });
}

/** Un personnage tiré sur quatre ne dit aucune foi ; les autres suivent les fois du monde selon le nombre de leurs villes. */
const SANS_FOI_SUR_CENT = 25;

export function foiTiree(graine: number, fois: readonly FoiProposee[]): string | null {
  const total = fois.reduce((n, f) => n + f.villes, 0);
  if (total === 0 || deriveSeed(graine, "sans-foi") % 100 < SANS_FOI_SUR_CENT) return null;
  let u = deriveSeed(graine, "foi-du-personnage") % total;
  return fois.find((f) => (u -= f.villes) < 0)?.nom ?? null;
}

/**
 * L'infobox avec cette foi (chaîne vide : aucune). `null` si rien ne change :
 * l'appelant n'écrit pas. Une entrée déjà là (« Religion », « Divinité »…)
 * garde son libellé et sa place.
 */
export function infoboxAvecLaFoi(infobox: InfoboxBlockData | null, foi: string): InfoboxBlockData | null {
  const entries = infobox?.entries ?? [];
  const texte = foi.trim();
  if ((foiEcrite(entries) ?? "") === texte) return null;
  const i = entries.findIndex(estUneEntreeDeFoi);
  if (texte === "") return { __v: 1, entries: entries.filter((_, k) => k !== i) };
  if (i < 0) return { __v: 1, entries: [...entries, { label: "Foi", value: texte }] };
  return { __v: 1, entries: entries.map((e, k) => (k === i ? { ...e, value: texte } : e)) };
}
