import { NextResponse, type NextRequest } from "next/server";
import { guardCombatRoute } from "@/lib/combats/routeGuard";
import { endCombat, journalCombatEvent } from "@/src/server/services/combats";
import { rendreLesMunitionsDeLaTable } from "@/src/server/services/tirDuPj";

/** Termine le combat. MJ seulement (V3.1-101). */
export async function POST(_request: NextRequest, { params }: { params: Promise<{ campaignId: string; combatId: string }> }) {
  const guard = await guardCombatRoute(params);
  if (!guard.ok) return guard.response;

  try {
    const combat = await endCombat(guard.supabase, { combatId: guard.params.combatId!, actorUserId: guard.userId });
    // V4-189 : la moitié des munitions tirées au jet ciblé (comptées sur la ligne du tireur) revient à son sac ; le
    // journal de la séance le dit. Le combat est déjà fini : une panne ici ne l'empêche pas, elle se journalise.
    try {
      const faits = await rendreLesMunitionsDeLaTable(guard.supabase, { combatId: combat.id, callerId: guard.userId });
      if (faits.length > 0) await journalCombatEvent(guard.supabase, combat, { target: "combat", targetId: combat.id, before: { status: combat.status }, after: { status: combat.status }, note: faits.join(" "), actorUserId: guard.userId });
    } catch (erreur) {
      console.error("V4-189 : munitions non rendues après le combat de la table", combat.id, erreur);
    }
    return NextResponse.json(combat, { status: 200 });
  } catch (error) {
    // L'acces est deja verifie : un echec ici est une erreur reelle, journalisee.
    console.error("Fin de combat en echec :", error);
    return NextResponse.json({ error: "Combat introuvable." }, { status: 404 });
  }
}
