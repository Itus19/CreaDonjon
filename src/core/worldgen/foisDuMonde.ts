import type { InfoboxBlockData } from "../schemas/blocks/infobox";
import { zHistoryPresent } from "../schemas/blocks/historySummary";
import { CLES_D_ECARTS, direLaFoi, direLesEcarts, STATUTS_DE_FOI } from "./courants";
import { deriveSeed } from "./seed";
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
}

const zPresent = zHistoryPresent.pick({ creeds: true, faiths: true });
const CACHEE = STATUTS_DE_FOI.indexOf("hidden");

/**
 * Les fois du monde, les plus répandues d'abord. Une foi qui n'est pratiquée
 * qu'en cachette n'y est pas : la liste dirait un secret (§25.4) ; qui la
 * connaît l'écrit à la main.
 */
export function foisDuMonde(brut: { creeds?: unknown; faiths?: unknown } | null): FoiProposee[] {
  const lu = zPresent.safeParse({ creeds: brut?.creeds ?? undefined, faiths: brut?.faiths ?? undefined });
  if (!lu.success) return [];
  const villes = new Map<number, number>();
  for (const [, ici] of lu.data.faiths ?? []) for (const [rang, , statut] of ici) if (statut !== CACHEE) villes.set(rang, (villes.get(rang) ?? 0) + 1);
  return (lu.data.creeds ?? [])
    .flatMap(([, name, family, ecarts], rang) => {
      const n = villes.get(rang) ?? 0;
      return n > 0 ? [{ nom: direLaFoi({ name, family }), villes: n, pratiques: direLesEcarts(ecarts.map((x) => CLES_D_ECARTS[x]!)) }] : [];
    })
    .sort((a, b) => b.villes - a.villes || a.nom.localeCompare(b.nom, "fr"));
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
