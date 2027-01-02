import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { competencesDeLAtelier, type CompetenceDeMagie } from "@/src/core/rules/atelierDeMagie";
import { sortsAppris } from "@/src/core/rules/castableSpells";
import type { Effort } from "@/src/core/rules/composer";
import { renfortDuLieu } from "@/src/core/rules/lieuxDeMagie";
import { affinage, lireLeSort, nombresDeLaRecette, recetteDuSort } from "@/src/core/rules/recettes";
import { rulesetOuvertA } from "@/src/server/repos/rules";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { surPlace } from "@/src/server/services/lieuxDeMagie";
import { prixPour, reserveDeMagie } from "@/src/server/services/magieDuMonde";
import { resolveEntryBlocksInRulesetBatch } from "@/src/server/services/rules";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-33 — ce que l'onglet Magie montre quand la magie vient du monde : de quoi
 * composer (éléments, intentions, niveaux, réserve, plafond du lieu) et le
 * grimoire (chaque sort connu, son coût du jour, ce qu'il engage, qui l'a
 * trouvé). Un mélange jamais essayé n'y figure pas (règle 5).
 *
 * Coût (docs/QUOTAS.md), à l'ouverture de l'onglet puis à chaque tour tant
 * qu'il est ouvert : la fiche et son état, le lieu, le ruleset, et une lecture
 * groupée des fiches de ses sorts.
 */
export interface SortDuGrimoire {
  key: string;
  nom: string;
  /** Ce qu'il coûte aujourd'hui à cette personne, et ce qui sort de sa réserve. */
  cout: number;
  points: number;
  affine: 0 | 1 | 2;
  effort: Effort;
  /** V5-42 : le bonus d'attaque et le DD de ce sort, d'après les compétences qu'il engage, là où l'on est. */
  attaque: number;
  dd: number;
  competences: { nom: string; niveau: number }[];
  trouvePar?: string;
}
export interface AtelierDeMagieVu {
  reserve: { reste: number; max: number } | null;
  /** Ce que le lieu ajoute au plafond. */
  renfort: number;
  catalogue: CompetenceDeMagie[];
  grimoire: SortDuGrimoire[];
  /** V5-34 : suivre une foi a des effets dans cette partie. */
  foi: boolean;
  /** V5-34 : les prières que sa Ferveur atteint, et la Faveur qui les paie ; absent : sa foi ne lui prête rien. */
  prieres?: { faveur: number; sorts: SortDuGrimoire[] };
  /** V5-35 : partie où l'on peut signer un pacte. */
  pacte: boolean;
  /** V5-35 : les sorts que sa puissance lui prête, et le crédit qui les paie. */
  prets?: { credit: number; sorts: SortDuGrimoire[] };
  /** Peut-elle inscrire un sort neuf dans les règles de cette partie ? */
  peutInscrire: boolean;
}

export async function atelierDeMagieVu(supabase: TypedClient, p: { entityId: string; campaignId: string | null; userId: string; locale: Locale }): Promise<AtelierDeMagieVu | null> {
  const lu = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale);
  if (!lu?.competences?.magie) return null;
  const prieres = lu.competences.foi?.prieres ?? new Set<string>();
  const prets = lu.competences.pacte?.prets ?? new Set<string>();
  const connus = [...new Set([...sortsAppris(lu.spellcastingData?.known), ...prieres, ...prets])];
  const [ctx, reserve, etat, ouvert, fiches] = await Promise.all([
    surPlace(supabase, lu, { campaignId: p.campaignId }),
    reserveDeMagie(supabase, lu),
    getEntityRuntimeState(supabase, lu.entityId, lu.campaignId),
    p.campaignId ? rulesetOuvertA(supabase, lu.rulesetId, p.userId) : Promise.resolve(false),
    connus.length > 0 ? resolveEntryBlocksInRulesetBatch(supabase, lu.rulesetId, connus) : null,
  ]);
  const c = ctx.competences!;
  const nomDe = new Map(c.catalogue.map((x) => [x.key, x.name]));
  const grimoire = connus.flatMap((key): SortDuGrimoire[] => {
    const fiche = fiches?.get(key);
    const sort = lireLeSort(key, fiche?.blocksByType);
    const prix = sort && prixPour(ctx, sort);
    if (!fiche || !sort || !prix) return [];
    const trouvePar = sort.casting.recipe?.found_by;
    const nombres = nombresDeLaRecette(c.lecteur, prix.skills);
    return [{
      key,
      nom: ctx.ruleNameByKey[key] ?? key,
      cout: prix.cout,
      points: prix.points,
      affine: affinage(recetteDuSort(c.catalogue, sort).cost, c.magie!.recettes[key] ?? 0),
      effort: prix.effort,
      attaque: nombres.attackBonus,
      dd: nombres.saveDc,
      competences: prix.skills.map((k) => ({ nom: nomDe.get(k) ?? k, niveau: c.lecteur.propres[k] ?? 0 })),
      ...(trouvePar ? { trouvePar } : {}),
    }];
  });
  const parCout = grimoire.sort((a, b) => a.cout - b.cout || a.nom.localeCompare(b.nom, "fr"));
  const exaucees = parCout.filter((s) => prieres.has(s.key) && s.effort.geste === "libre");
  const pretes = parCout.filter((s) => prets.has(s.key) && s.effort.geste === "libre");
  return {
    ...(pretes.length > 0 ? { prets: { credit: c.pacte?.pacte?.points ?? 0, sorts: pretes } } : {}),
    pacte: c.pacte !== undefined,
    ...(exaucees.length > 0 ? { prieres: { faveur: c.foi?.entendu === false ? 0 : (c.foi?.foi?.points ?? 0), sorts: exaucees } } : {}),
    foi: c.foi !== undefined,
    reserve: reserve ? { reste: reserve.reste, max: reserve.max } : null,
    renfort: renfortDuLieu(c.magie!.lieu),
    catalogue: competencesDeLAtelier(c.catalogue, c.lecteur.propres, etat.practice?.mixes ?? []),
    grimoire: parCout.filter((s) => !prieres.has(s.key) && !prets.has(s.key)),
    peutInscrire: ouvert,
  };
}
