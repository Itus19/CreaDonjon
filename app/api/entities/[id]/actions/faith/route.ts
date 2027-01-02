import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { faithActionSchema } from "@/lib/characterActions/schemas";
import type { Locale } from "@/src/i18n/request";
import { FOI_FR } from "@/src/i18n/foiFr";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { accorderDeLaFaveur, jugerParSaFoi, rendreUnRite } from "@/src/server/services/foiEnJeu";
import { isWorldAdmin } from "@/src/server/services/permissions";

const REFUS = { sans_regles: "Dans cette partie, les fois n'ont pas d'effet.", sans_foi: FOI_FR.sans_foi, deja_fait: FOI_FR.deja_fait } as const;

/**
 * V5-34 : un geste de foi fait depuis la fiche. Le rite appartient à qui joue ;
 * dire où il se rend, noter un acte ou accorder de la Faveur, à qui mène.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, faithActionSchema);
  if (!guard.ok) return guard.response;
  const { supabase, userId, entityId, body } = guard;
  const ctx = await resolveCharacterActionContext(supabase, entityId, body.campaignId, (await getLocale()) as Locale);
  if (!ctx) return NextResponse.json({ error: "Fiche introuvable." }, { status: 404 });

  const { geste } = body;
  const ditLeLieu = geste.kind === "rite" && geste.place !== undefined;
  if ((geste.kind !== "rite" || ditLeLieu) && !(await isWorldAdmin(supabase, { worldId: ctx.worldId, userId }))) {
    return NextResponse.json({ error: "Seule la personne qui mène la partie le décide." }, { status: 403 });
  }
  if (geste.kind === "rite") {
    const lieu = geste.place === "sacred" ? { ou: "terre_sacree" as const, lieu: "table" } : geste.place === "temple" ? { ou: "temple" as const } : geste.place ? { ou: "ailleurs" as const } : undefined;
    const r = await rendreUnRite(supabase, ctx, { userId, ...(lieu ? { lieu } : {}) });
    return r.ok ? NextResponse.json({ faits: r.faits }) : NextResponse.json({ error: REFUS[r.refus] }, { status: 409 });
  }
  if (geste.kind === "act") return NextResponse.json({ faits: await jugerParSaFoi(supabase, ctx, [geste.act], userId) });
  const r = await accorderDeLaFaveur(supabase, ctx, { points: geste.points, userId });
  return r.ok ? NextResponse.json({ faits: [], points: r.points }) : NextResponse.json({ error: REFUS[r.refus] }, { status: 409 });
}
