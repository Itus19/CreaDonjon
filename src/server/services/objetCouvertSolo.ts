import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { basculerLaCouverture, gesteDeCouverture } from "@/src/core/rules/objetCouvert";
import { nommeDansLaPhrase } from "@/src/core/rules/clerc";
import { normalizeForMatching } from "@/src/core/linker/normalize";
import { updateCombatParticipant } from "@/src/server/repos/combats";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import type { ActionCommuneJouee } from "@/src/server/services/actionsCommunesSolo";
import { interagirEnSolo } from "@/src/server/services/interactionSolo";
import { effetsDuCombat } from "@/src/server/services/marquesEtTransferts";
import { lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import { couverturesDesLignes } from "@/src/server/services/zonesLecture";

type TypedClient = SupabaseClient<Database>;

const OBJET_DIT = /\b(objet|pierre|caillou|bol|heaume|casque|cape|couvercle|tenebres|lumiere)\b/;

/**
 * V4-195 — en solo, « je couvre la pierre des Ténèbres de mon heaume » (ou « je la découvre ») : l'objet du sort au
 * contact du personnage se recouvre, et l'effet est bloqué (`couvert`, lu par `zonesDesLignes`), ou se découvre.
 * C'est une interaction avec un objet (la gratuite du tour, puis l'action). `null` : la phrase n'en parle pas, hors
 * combat, ou aucun objet de sort à recouvrir au contact (la phrase suit alors son chemin).
 *
 * Coût (QUOTAS) : rien pour une autre phrase ; sinon le tour du personnage, les effets du combat, puis l'écriture
 * du tour et de l'objet.
 */
export async function couvertureSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; text: string },
): Promise<{ geste: ActionCommuneJouee["geste"]; fait: string } | null> {
  const geste = gesteDeCouverture(p.text);
  if (!geste) return null;
  const lu = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
  if (!lu) return null;
  const pcEntityIds = new Set([p.ctx.entityId]);
  const effets = await effetsDuCombat(supabase, { campaignId: p.campaignId, combatId: lu.combatId, participants: lu.lignes, pcEntityIds, callerIsGm: true });
  const offertes = couverturesDesLignes(effets, lu.lignes, pcEntityIds, [lu.ligne]).filter((c) => c.couvert === (geste === "decouvrir"));
  if (offertes.length === 0) return null;
  // « je me couvre derrière le mur » ne parle pas de l'objet : il faut le nommer, ou dire ce qui le recouvre.
  const i = nommeDansLaPhrase(p.text, offertes.map((c) => c.objet));
  if (i === null && !OBJET_DIT.test(normalizeForMatching(p.text))) return null;
  const choisie = offertes[i ?? 0]!;
  const objet = lu.lignes.find((l) => l.id === choisie.objetId);
  if (!objet) return null;
  const paye = await interagirEnSolo(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
  if (!paye) return null;
  const etats = Array.isArray(objet.conditions) ? objet.conditions.filter((c): c is string => typeof c === "string") : [];
  await updateCombatParticipant(supabase, objet.id, { conditions: basculerLaCouverture(etats, geste === "couvrir") as unknown as Json });
  const cout = paye.payee === "gratuite" ? "" : " (seconde interaction : elle prend l'action)";
  const fait = geste === "couvrir" ? `${p.ctx.entityName} recouvre l'objet de ${choisie.objet}${cout} : l'effet est bloqué.` : `${p.ctx.entityName} découvre l'objet de ${choisie.objet}${cout} : l'effet reprend.`;
  return { geste: paye.geste, fait };
}
