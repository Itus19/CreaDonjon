import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lireLOrigine } from "@/src/core/butin/vue";
import { inscriptionNonLue, lireSonInscription } from "@/src/core/butin/savoir";
import type { ObjetFait } from "@/src/core/butin/recette";
import type { LangueEcrite } from "@/src/core/rules/etudesEtat";
import { ligneNommeeDansLaPhrase, ligneVueParLeJoueur } from "@/src/core/rules/identification";
import { lireLInscription } from "@/src/core/rules/inscriptions";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { HAUTS_FAITS_FR, SAVOIR_FR } from "@/src/i18n/butinFr";
import { formatCpFr } from "@/src/i18n/fr";
import { dansSaLangue } from "@/src/i18n/languesFr";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { resolveRuleNames } from "@/src/server/services/referenceChips";
import { itemLabel } from "@/src/server/services/characterActions";
import { tenirLaPage } from "@/src/server/services/hautsFaitsDObjet";
import { loadInventory, writeInventory } from "@/src/server/services/sacEcriture";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;
type Signe = InventoryItem & { made: ObjetFait };

/**
 * V4-407 (specs/butin-procedural.md §9) — lire l'inscription d'un objet assemblé : son nom et d'où il vient, dans la langue
 * du peuple de sa ville. Elle passe par la même porte que celles d'un lieu (`lireLInscription`) : ce qu'on ne lit pas reste
 * au serveur (règle 5). Là où tout le monde se comprend, on la lit toujours.
 *
 * `payer` : un scribe d'ici rend cette langue contre ce prix ; `null` si personne ne le peut, `false` si la bourse ne suit pas.
 *
 * Coût : le sac (une lecture), la page de la ville d'origine et son nom (deux), une écriture quand on lit.
 */
export async function lireSurUnObjet(
  supabase: TypedClient,
  p: { worldId?: string; campaignId?: string; entityId: string; userId: string; rulesetId: string; texte: string; /** Rien d'autre à lire ici : la phrase peut taire l'objet. */ seul: boolean; lit: (l: LangueEcrite) => boolean; scribe: boolean; payer: (l: LangueEcrite) => Promise<number | false | null> },
): Promise<string | null> {
  const sac = await loadInventory(supabase, p.entityId);
  const signes = (sac?.data.items ?? []).filter((i): i is Signe => inscriptionNonLue(i.made));
  if (!sac || signes.length === 0) return null;
  const cles = signes.flatMap((i) => ("ref" in i && i.ref.kind === "rule" ? [i.ref.key] : []));
  const noms = Object.fromEntries(await resolveRuleNames(supabase, p.rulesetId, "fr", [...new Set(cles)]));
  const nomVu = (i: InventoryItem) => itemLabel(ligneVueParLeJoueur(i, new Map()), noms);
  const nommee = ligneNommeeDansLaPhrase(p.texte, signes.map((i) => ({ id: i.id, nom: nomVu(i) })));
  const item = signes.find((i) => i.id === nommee) ?? (p.seul ? signes[0] : undefined);
  if (!item) return null;
  const objet = `« ${nomVu(item)} »`;

  const origine = lireLOrigine(item.made.origin);
  const ville = origine?.ville ?? null;
  const [[bloc], [page]] = ville ? await Promise.all([listBlocksByTypeForEntities(supabase, [ville], "settlement"), listEntitiesByIds(supabase, [ville])]) : [[], []];
  const lue = zSettlementBlockData.safeParse(bloc?.data);
  const langue = (lue.success ? lue.data.history_present?.languages?.people : null) ?? null;
  const dit = SAVOIR_FR.inscription({ objet, nom: item.made.name ?? null, ville: page?.name ?? null, annee: origine?.annee ?? null,
    faits: (item.made.deeds ?? []).filter((d) => !d.lived).map((d) => HAUTS_FAITS_FR.titre(d.kind, d.ref)), panoplie: item.made.set?.name ?? null });
  const vue = lireLInscription({ langue, dit }, p.lit);

  let paye: number | null = null;
  if (!vue.lue) {
    if (!p.scribe) return SAVOIR_FR.inscriptionIllisible(objet, dansSaLangue(vue.langue));
    const prix = await p.payer(vue.langue);
    if (prix === null) return SAVOIR_FR.inscriptionIllisible(objet, dansSaLangue(vue.langue));
    if (prix === false) return SAVOIR_FR.bourseVide;
    paye = prix;
  }
  // Payer le scribe a changé la bourse, dans le même bloc : le sac se relit.
  const frais = paye === null ? sac : await loadInventory(supabase, p.entityId);
  if (!frais) return null;
  const ecrit = await writeInventory(supabase, frais, { ...frais.data, items: frais.data.items.map((i) => (i.id === item.id && i.made ? { ...i, made: lireSonInscription(i.made) } : i)) }, p.userId);
  if ("error" in ecrit) console.error("[V4-407] Inscription lue, mais non retenue dans le sac", item.id, ecrit.error);
  // V4-410 : ce qu'on vient de lire s'ajoute à la page de l'objet, s'il en a une.
  else if (item.made.page && p.campaignId && p.worldId) await tenirLaPage(supabase, { worldId: p.worldId, campaignId: p.campaignId, userId: p.userId, item: { ...item, made: lireSonInscription(item.made) }, base: ("ref" in item && item.ref.kind === "rule" ? noms[item.ref.key] : null) ?? "" });
  return `${paye === null ? "" : `${SAVOIR_FR.scribe(formatCpFr(paye))} `}${dit}`;
}
