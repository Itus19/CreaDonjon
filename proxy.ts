import { NextResponse, type NextRequest } from "next/server";
import { coteDeLHote, origineDuCote } from "@/lib/poste/cote";
import { modePoste, renvoiAuPortail, urlDuPortail } from "@/lib/poste/mode";
import { updateSession } from "@/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
  // V5-72 (ADR 0238) : sur l'app installée, l'hôte dit la base. Un autre nom qui mène à cette machine
  // (une page web qui détourne son DNS) n'obtient rien ; une page d'un côté n'écrit pas de l'autre.
  const poste = modePoste();
  const cote = coteDeLHote(request.headers.get("host"), poste);
  if (!cote) return new NextResponse(null, { status: 421 });
  const origine = request.headers.get("origin");
  if (poste && origine && origine !== origineDuCote(cote) && request.method !== "GET" && request.method !== "HEAD") {
    return NextResponse.json({ error: "Cette demande vient d'une autre adresse." }, { status: 403 });
  }
  // V4-4 : sur l'app installée, ce qui demande un secret du serveur se fait sur le portail.
  if (poste) {
    const { pathname, search } = request.nextUrl;
    const renvoi = renvoiAuPortail(request.method, pathname);
    if (renvoi === "page") return NextResponse.redirect(`${urlDuPortail()}${pathname}${search}`, 303);
    if (renvoi === "geste") return NextResponse.json({ error: `Ce geste se fait sur le portail : ${urlDuPortail()}` }, { status: 409 });
  }
  return await updateSession(request, cote);
}

export const config = {
  // `azgaar/` (V4-244) : des fichiers publics, demandes par un cadre isole qui n'envoie aucun cookie.
  matcher: [
    "/((?!_next/static|_next/image|azgaar/|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
