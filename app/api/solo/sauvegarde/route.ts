import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { GameSaveRefusal, exportGameSave, gameSaveFilename } from "@/src/server/services/gameSave";

/**
 * V3.2-238 (ADR 0140) — enregistrer une partie solo dans un fichier.
 *
 * GET ?campaignId=… : réservé à la personne qui possède la partie (le
 * fichier contient ce que seul le MJ sait), vérifié par le service avant
 * toute lecture, puis par la RLS de chaque table. Rend `{ save, warnings,
 * suggestedFilename }` plutôt qu'un téléchargement direct, comme l'export de
 * monde : l'écran montre les avertissements avant d'enregistrer le fichier.
 */

const zCampaignId = z.string().uuid();

export async function GET(request: NextRequest) {
  const parsed = zCampaignId.safeParse(request.nextUrl.searchParams.get("campaignId"));
  if (!parsed.success) return NextResponse.json({ error: "Partie invalide." }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

  try {
    const { save, warnings } = await exportGameSave(supabase, { gameId: parsed.data, userId: user.id });
    return NextResponse.json({ save, warnings, suggestedFilename: gameSaveFilename(save) }, { status: 200 });
  } catch (error) {
    if (error instanceof GameSaveRefusal) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Export de sauvegarde :", error);
    return NextResponse.json({ error: "L'enregistrement de la partie a échoué." }, { status: 500 });
  }
}
