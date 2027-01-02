import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { laMachineEstPrete, origineDuCote } from "@/lib/poste/cote";
import { modePoste } from "@/lib/poste/mode";
import { coteDeLaRequete } from "@/lib/supabase/cote";
import { createClient } from "@/lib/supabase/server";
import { demanderSesRegles, poserSesRegles, preparerSesRegles } from "@/src/server/services/copieDesRegles";

/**
 * V5-73 — copier ses règles de la table vers la machine. Le navigateur fait
 * l'aller et retour, chaque étape ne voit qu'une base, et l'adresse ne porte
 * qu'un jeton à usage unique :
 * machine (POST, le bouton) → table (`demande`) → machine (`paquet`) → Compte.
 */
const jetonSchema = z.string().regex(/^[0-9a-f]{64}$/);

const introuvable = () => new NextResponse(null, { status: 404 });
const suite = (cote: "table" | "machine", params: Record<string, string>) => NextResponse.redirect(`${origineDuCote(cote)}/auth/regles?${new URLSearchParams(params)}`, 303);
const retour = (params: Record<string, string>) => NextResponse.redirect(`${origineDuCote("machine")}/?${new URLSearchParams({ vue: "compte", ...params })}#compte-section-regles`, 303);

export async function POST() {
  if (!modePoste() || (await coteDeLaRequete()) !== "machine") return introuvable();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(`${origineDuCote("machine")}/login`, 303);
  return suite("table", { demande: await demanderSesRegles(supabase, user.id) });
}

export async function GET(request: NextRequest) {
  if (!modePoste() || !laMachineEstPrete()) return introuvable();
  const cote = await coteDeLaRequete();
  const jeton = jetonSchema.safeParse(request.nextUrl.searchParams.get(cote === "table" ? "demande" : "paquet"));
  if (!jeton.success) return retour({ regles: "perimee" });
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  try {
    if (cote === "table") {
      if (!user) return retour({ regles: error?.name === "AuthRetryableFetchError" ? "hors-ligne" : "connexion" });
      const pret = await preparerSesRegles(supabase, user.id, jeton.data);
      return pret.etat === "prete" ? suite("machine", { paquet: pret.jeton }) : retour({ regles: pret.etat });
    }
    if (!user) return NextResponse.redirect(`${origineDuCote("machine")}/login`, 303);
    const bilan = await poserSesRegles(supabase, user.id, jeton.data);
    return bilan ? retour({ regles: "faite", jeux: String(bilan.rulesets), nombre: String(bilan.regles), ecartes: String(bilan.ecartes) }) : retour({ regles: "perimee" });
  } catch (erreur) {
    console.error("Copie des règles interrompue", erreur);
    return retour({ regles: "echec" });
  }
}
