import { NextResponse, type NextRequest } from "next/server";
import { pageDuCote, tirerUnBillet } from "@/lib/poste/billet";
import { laMachineEstPrete, origineDuCote } from "@/lib/poste/cote";
import { modePoste } from "@/lib/poste/mode";
import { coteDeLaRequete } from "@/lib/supabase/cote";
import { createClient } from "@/lib/supabase/server";
import { getOwnProfile } from "@/src/server/repos/account";

/**
 * V5-72 — la porte, côté table : qui est connecté en ligne passe sur sa
 * machine avec un billet. Aucune donnée ne traverse, seulement qui l'on est.
 */
export async function GET(request: NextRequest) {
  if (!modePoste() || !laMachineEstPrete() || (await coteDeLaRequete()) !== "table") return new NextResponse(null, { status: 404 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", origineDuCote("table")));
  const profil = await getOwnProfile(supabase, user.id);
  const vers = pageDuCote(request.nextUrl.searchParams.get("vers"), origineDuCote("machine"));
  const suite = new URL("/auth/poste", origineDuCote("machine"));
  suite.searchParams.set("billet", tirerUnBillet({ id: user.id, email: user.email ?? "", nom: profil?.display_name ?? "" }));
  suite.searchParams.set("vers", `${vers.pathname}${vers.search}`);
  return NextResponse.redirect(suite);
}
