import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { pactActionSchema } from "@/lib/characterActions/schemas";
import type { Locale } from "@/src/i18n/request";
import { PACTE_FR } from "@/src/i18n/pacteFr";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { demanderDavantage, puissanceDeLaTable, puissanceDuMonde, rendreLeService, rompreLePacte, scellerLePacte, type GesteFait } from "@/src/server/services/pacteEnJeu";
import { isWorldAdmin } from "@/src/server/services/permissions";

/**
 * V5-35 : un geste de pacte fait depuis la fiche, à la table ; en solo, il
 * s'écrit dans la phrase. Demander davantage ou rompre appartient à qui joue ;
 * signer, tenir le service pour rendu ou dire que la puissance n'est plus, à
 * qui mène.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, pactActionSchema);
  if (!guard.ok) return guard.response;
  const { supabase, userId, entityId, body } = guard;
  const ctx = await resolveCharacterActionContext(supabase, entityId, body.campaignId, (await getLocale()) as Locale);
  if (!ctx) return NextResponse.json({ error: "Fiche introuvable." }, { status: 404 });

  const { geste } = body;
  const duMj = geste.kind === "seal" || geste.kind === "served" || geste.kind === "gone";
  if (duMj && !(await isWorldAdmin(supabase, { worldId: ctx.worldId, userId }))) {
    return NextResponse.json({ error: "Seule la personne qui mène la partie le décide." }, { status: 403 });
  }
  const qui = { userId, actor: duMj ? ("gm" as const) : ("player" as const) };
  let r: GesteFait;
  switch (geste.kind) {
    case "seal": {
      const power = "source" in geste.power ? await puissanceDuMonde(supabase, ctx.worldId, geste.power.source) : puissanceDeLaTable(geste.power.name, geste.power.kind);
      r = power ? await scellerLePacte(supabase, ctx, { ...qui, power }) : { ok: false, refus: PACTE_FR.plusLa };
      break;
    }
    case "more":
      r = await demanderDavantage(supabase, ctx, qui);
      break;
    case "served":
      r = await rendreLeService(supabase, ctx, qui);
      break;
    default:
      r = await rompreLePacte(supabase, ctx, { ...qui, comment: geste.kind === "gone" ? "gone" : "refused" });
  }
  return r.ok ? NextResponse.json({ faits: r.faits }) : NextResponse.json({ error: r.refus }, { status: 409 });
}
