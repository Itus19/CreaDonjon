import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { laMachineEstPrete, origineDuCote } from "@/lib/poste/cote";
import { modePoste } from "@/lib/poste/mode";
import { zJeton } from "@/lib/poste/passage";
import { coteDeLaRequete } from "@/lib/supabase/cote";
import { createClient } from "@/lib/supabase/server";
import { demanderSesRegles, poserSesRegles, preparerSesRegles } from "@/src/server/services/copieDesRegles";

/**
 * V5-73 — copier ses règles de la table vers la machine. Le navigateur fait
 * l'aller et retour, chaque étape ne voit qu'une base, et l'adresse ne porte
 * qu'un jeton à usage unique :
 * machine (POST, le bouton) → table (`demande`) → machine (`paquet`) → Compte.
 *
 * V5-74 : une descente de parties commence par le même aller et retour.
 * `descente` porte alors son jeton, et l'arrivée est l'écran de la descente.
 */
const zParams = z.object({ demande: zJeton.optional(), paquet: zJeton.optional(), descente: zJeton.optional() });

const introuvable = () => new NextResponse(null, { status: 404 });
const vers = (cote: "table" | "machine", chemin: string, params: Record<string, string | undefined>) =>
  NextResponse.redirect(`${origineDuCote(cote)}${chemin.replace("?", `?${new URLSearchParams(Object.entries(params).filter((p): p is [string, string] => p[1] !== undefined))}`)}`, 303);

export async function POST() {
  if (!modePoste() || (await coteDeLaRequete()) !== "machine") return introuvable();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return vers("machine", "/login", {});
  return vers("table", "/auth/regles?", { demande: await demanderSesRegles(supabase, user.id) });
}

export async function GET(request: NextRequest) {
  if (!modePoste() || !laMachineEstPrete()) return introuvable();
  const cote = await coteDeLaRequete();
  const params = zParams.safeParse(Object.fromEntries(request.nextUrl.searchParams)).data;
  const descente = params?.descente;
  const arreter = (raison: string) => (descente ? vers("machine", "/descente?", { arret: raison }) : vers("machine", "/?#compte-section-regles", { vue: "compte", regles: raison }));
  const jeton = cote === "table" ? params?.demande : params?.paquet;
  if (!jeton) return arreter("perimee");
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  try {
    if (cote === "table") {
      if (!user) return arreter(error?.name === "AuthRetryableFetchError" ? "hors-ligne" : "connexion");
      const pret = await preparerSesRegles(supabase, user.id, jeton);
      return pret.etat === "prete" ? vers("machine", "/auth/regles?", { paquet: pret.jeton, descente }) : arreter(pret.etat);
    }
    if (!user) return vers("machine", "/login", {});
    const bilan = await poserSesRegles(supabase, user.id, jeton);
    if (!bilan) return arreter("perimee");
    if (descente) return vers("machine", "/descente?", { travail: descente });
    return vers("machine", "/?#compte-section-regles", { vue: "compte", regles: "faite", nombre: String(bilan.regles), ecartes: String(bilan.ecartes) });
  } catch (erreur) {
    console.error("Copie des règles interrompue", erreur);
    return arreter("echec");
  }
}
