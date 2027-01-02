import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { modePoste } from "@/lib/poste/mode";
import { coteDeLaRequete } from "@/lib/supabase/cote";
import { createClient } from "@/lib/supabase/server";
import { GameSaveRefusal, importGameSave } from "@/src/server/services/gameSave";
import { listerLesVersions, lireUneVersion, zNomDeVersion } from "@/src/server/services/registreDeSynchro";

/**
 * V5-5 — les versions qu'un échange a remplacées, gardées dans le dossier de
 * l'app : les lister, en reprendre une comme partie à part. Elles sont rangées
 * par compte, et la reprise passe par les mêmes gardes qu'un fichier choisi.
 */
const zReprise = z.object({ partie: z.uuid(), version: zNomDeVersion }).strict();

async function personne() {
  if (!modePoste() || (await coteDeLaRequete()) !== "machine") return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user && { supabase, userId: user.id };
}
const inconnu = () => NextResponse.json({ error: "Introuvable." }, { status: 404 });

export async function GET(request: NextRequest) {
  const qui = await personne();
  const partie = z.uuid().safeParse(request.nextUrl.searchParams.get("partie"));
  if (!qui || !partie.success) return inconnu();
  return NextResponse.json({ versions: await listerLesVersions(qui.userId, partie.data) });
}

export async function POST(request: NextRequest) {
  const qui = await personne();
  if (!qui) return inconnu();
  const voulu = zReprise.safeParse(await request.json().catch(() => null));
  if (!voulu.success) return NextResponse.json({ error: "Version invalide." }, { status: 400 });
  if (!(await listerLesVersions(qui.userId, voulu.data.partie)).includes(voulu.data.version)) return inconnu();
  try {
    const raw = await lireUneVersion(qui.userId, voulu.data.partie, voulu.data.version);
    return NextResponse.json(await importGameSave(qui.supabase, { userId: qui.userId, raw, choice: "copie" }));
  } catch (erreur) {
    if (erreur instanceof GameSaveRefusal) return NextResponse.json({ error: erreur.message }, { status: erreur.status });
    console.error("Reprise d'une version gardée", erreur);
    return NextResponse.json({ error: "La reprise de cette version a échoué." }, { status: 500 });
  }
}
