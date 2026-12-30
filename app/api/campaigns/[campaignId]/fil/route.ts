import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { z } from "zod";
import { buildFilApres, buildFilAvant, buildFilOuverture } from "@/src/server/services/turnFil";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { checkCombatAccess } from "@/src/server/services/combats";
import { lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import { reactionAvailable } from "@/src/core/rules/rollWindow";
import { lireConduiteDuPj, phraseObeir } from "@/src/server/services/conduiteALaBascule";

/**
 * V3-D4 — Le fil de la session OUVERTE de cette campagne, tel qu'il vit
 * réellement en base. Même repli lecture-seule que `.../dice-rolls` (RLS
 * `session_events_select` filtre déjà ce que cet appelant a le droit de
 * voir, aucun second contrôle ici) : cette route ne fait qu'ouvrir/retrouver
 * la session puis relire son fil, rien d'écrit.
 *
 * V3.2-27 : l'heure de la scène ferme la ligne du dernier tour (une ligne de
 * `scene_states` de plus par lecture ; le sondage des conséquences, lui, ne
 * tourne plus que quand leur onglet est ouvert : le compte baisse).
 */
/**
 * V3.2-244 : `apres`, le dernier `seq` que l'écran connaît (facultatif : sans lui, les derniers tours).
 * V4-374 : `depuis`, le début de ce que l'écran montre, pour tout en relire ; `avant`, ce même début, pour les tours
 * d'avant ; `debut`, la date où commence le combat dont on lit le journal. Un seul des quatre à la fois.
 */
/** V4-64 : `pj`, le personnage de l'écran solo, dont le compte du tour se lit en combat (facultatif). */
/** V4-166 : `deplie=1`, le journal de l'écran de bataille : chaque effet à part, sans la ligne du tour du solo. */
const requete = z.object({ apres: z.coerce.number().int().min(0).optional(), depuis: z.coerce.number().int().min(0).optional(), avant: z.coerce.number().int().min(1).optional(), debut: z.iso.datetime({ offset: true }).optional(), pj: z.string().uuid().optional(), deplie: z.literal("1").optional() });

export async function GET(request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  const q = (cle: string) => request.nextUrl.searchParams.get(cle) ?? undefined;
  const lue = requete.safeParse({ apres: q("apres"), depuis: q("depuis"), avant: q("avant"), debut: q("debut"), pj: q("pj"), deplie: q("deplie") });
  if (!lue.success) return NextResponse.json({ error: "Paramètre de lecture du fil invalide." }, { status: 400 });
  const { apres, avant, pj } = lue.data;
  const replier = lue.data.deplie === undefined;
  const supabase = await createClient();
  const [sessionId, scene] = await Promise.all([getOrOpenSessionForCampaign(supabase, campaignId), getSceneState(supabase, campaignId)]);
  // V4-166 : le journal déplié du MJ prend aussi les notes des modifications de combat ; une lecture de plus, le
  // journal de l'écran de bataille seulement. Jamais pour une joueuse (PV et gestes des adversaires).
  // MJ = administration du monde de la partie, comme pour les routes du combat (`checkCombatAccess`).
  const notesDeCombat = !replier && (await estMjDuCombat(supabase, campaignId));
  // V4-374 : les tours d'avant ne disent rien du présent : ni combat en cours, ni compte du tour.
  if (avant !== undefined) return NextResponse.json(await buildFilAvant(supabase, sessionId, avant, { replier, notesDeCombat }), { status: 200 });
  // V3.2-244 : avec `apres`, seulement la fin du fil, de `depuis` (début de tour) ; sans, les derniers tours (V4-374).
  const { items, depuis } =
    apres === undefined
      ? await buildFilOuverture(supabase, sessionId, { maintenant: scene?.time ?? null, replier, notesDeCombat, depuis: lue.data.depuis, ecritDepuis: lue.data.debut })
      : await buildFilApres(supabase, sessionId, apres, scene?.time ?? null, replier, notesDeCombat);
  // V4-64 (ADR 0151) : en combat, le compte du tour du personnage (le bandeau du tour) ; deux lectures (le combat,
  // ses lignes, sous la RLS de l'appelant), seulement quand la scène a un combat en cours. Hors combat : `null`.
  const tour = pj && scene?.activeCombatId ? await lireTourDuPj(supabase, { campaignId, entityId: pj }) : null;
  // V4-114 (esquisse solo A) : l'ordre que suit le personnage ce tour (Injonction, Confusion tirée), pour le bandeau
  // au-dessus de la phrase ; une lecture de ses effets, seulement en combat. Ce sont ses propres effets : rien de caché.
  const conduite = tour ? await lireConduiteDuPj(supabase, { campaignId, ligne: tour.ligne, lignes: tour.lignes, stamp: tour.stamp }) : null;
  // V3.2-67 : le combat en cours, déjà dans la scène lue : le rail s'allume sans requête de plus.
  return NextResponse.json(
    { items, depuis, combatId: scene?.activeCombatId ?? null, tourDuPj: tour?.budget ?? null, reactionDuPjDepensee: tour ? !reactionAvailable(tour.usage, tour.stamp, tour.rang) : undefined, conduiteDuPj: conduite ? { ...conduite.bandeau, obeir: phraseObeir(conduite) } : null },
    { status: 200 },
  );
}

/** V4-166 : l'appelant mène-t-il cette partie ? Deux lectures (la partie, l'administration du monde). */
async function estMjDuCombat(supabase: Awaited<ReturnType<typeof createClient>>, campaignId: string): Promise<boolean> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user !== null && (await checkCombatAccess(supabase, { userId: user.id, campaignId })) === "ok";
}
