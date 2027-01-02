import { NextResponse, type NextRequest } from "next/server";
import { zJeton } from "@/lib/poste/passage";
import { pageDuCote, prendreLeBillet } from "@/lib/poste/billet";
import { origineDuCote } from "@/lib/poste/cote";
import { modePoste } from "@/lib/poste/mode";
import { coteDeLaRequete } from "@/lib/supabase/cote";
import { ouvrirLaSessionDeLaMachine } from "@/lib/supabase/sessionDuPoste";

/** V5-72 — la porte, côté machine : le billet tiré par la table ouvre la session d'ici. */
export async function GET(request: NextRequest) {
  if (!modePoste() || (await coteDeLaRequete()) !== "machine") return new NextResponse(null, { status: 404 });
  const origine = origineDuCote("machine");
  const billet = zJeton.safeParse(request.nextUrl.searchParams.get("billet"));
  const personne = billet.success ? prendreLeBillet(billet.data) : null;
  if (!personne) return NextResponse.redirect(new URL("/login", origine));
  await ouvrirLaSessionDeLaMachine(personne);
  return NextResponse.redirect(pageDuCote(request.nextUrl.searchParams.get("vers"), origine));
}
