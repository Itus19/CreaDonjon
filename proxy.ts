import { NextResponse, type NextRequest } from "next/server";
import { modePoste, renvoiAuPortail, urlDuPortail } from "@/lib/poste/mode";
import { updateSession } from "@/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
  // V4-4 : sur l'app installée, ce qui demande un secret du serveur se fait sur le portail.
  if (modePoste()) {
    const { pathname, search } = request.nextUrl;
    const renvoi = renvoiAuPortail(request.method, pathname);
    if (renvoi === "page") return NextResponse.redirect(`${urlDuPortail()}${pathname}${search}`, 303);
    if (renvoi === "geste") return NextResponse.json({ error: `Ce geste se fait sur le portail : ${urlDuPortail()}` }, { status: 409 });
  }
  return await updateSession(request);
}

export const config = {
  // `azgaar/` (V4-244) : des fichiers publics, demandes par un cadre isole qui n'envoie aucun cookie.
  matcher: [
    "/((?!_next/static|_next/image|azgaar/|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
