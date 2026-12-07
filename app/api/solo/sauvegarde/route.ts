import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { GameSaveRefusal, exportGameSave, gameSaveFilename, importGameSave } from "@/src/server/services/gameSave";

/**
 * V3.2-238 (ADR 0140) — enregistrer une partie solo dans un fichier.
 *
 * GET ?campaignId=… : réservé à la personne qui possède la partie (le
 * fichier contient ce que seul le MJ sait), vérifié par le service avant
 * toute lecture, puis par la RLS de chaque table. Rend `{ save, warnings,
 * suggestedFilename }` plutôt qu'un téléchargement direct, comme l'export de
 * monde : l'écran montre les avertissements avant d'enregistrer le fichier.
 *
 * V3.2-239 — POST `{ save }` : reprendre une partie depuis un fichier. Le
 * fichier entier est validé par son schéma Zod (`readGameSave`) dans le
 * service ; la partie n'est remplacée que si le fichier est plus récent, et
 * seulement par la personne qui la possède (vérifié par le service, puis par
 * la RLS de chaque écriture de `import_game_save`). Rend le verdict :
 * `reprise`, `identiques`, `plus_ancienne` ou `divergentes` (ces trois-là
 * avec le tour et la date des deux côtés). V3.2-240 : `choice` tranche une
 * divergence — `fichier` remplace la partie d'ici, `copie` garde les deux
 * (le fichier devient une partie à part, verdict `copie`).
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

const zImport = z.object({ save: z.unknown(), choice: z.enum(["fichier", "copie"]).optional() }).strict();

export async function POST(request: NextRequest) {
  const parsed = zImport.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Requête invalide : un fichier de sauvegarde est attendu." }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

  try {
    const result = await importGameSave(supabase, { userId: user.id, raw: parsed.data.save, choice: parsed.data.choice });
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof GameSaveRefusal) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Reprise de sauvegarde :", error);
    return NextResponse.json({ error: "La reprise de la partie a échoué." }, { status: 500 });
  }
}
