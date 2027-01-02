import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { tirerUnBillet } from "@/lib/poste/billet";
import { laMachineEstPrete, origineDuCote } from "@/lib/poste/cote";
import { modePoste } from "@/lib/poste/mode";
import { zJeton } from "@/lib/poste/passage";
import { coteDeLaRequete } from "@/lib/supabase/cote";
import { createClient } from "@/lib/supabase/server";
import { getOwnProfile } from "@/src/server/repos/account";
import { demanderSesRegles } from "@/src/server/services/copieDesRegles";
import { commencer, recevoir, servir, travaux } from "@/src/server/services/descente";

/**
 * V5-74 — descendre des parties solo de la table sur la machine.
 * table (POST, le bouton) → machine (`debut`, la session et la demande des
 * règles) → `/auth/regles` → `/descente`, qui lance chaque pas :
 * table (`pas`) → machine (`colis`) → `/descente`.
 * Un pas par chargement de page : un navigateur s'arrête au bout de vingt redirections.
 */
const zParties = z.array(z.uuid()).min(1).max(500);
const zParams = z.object({ debut: zJeton.optional(), pas: zJeton.optional(), colis: zJeton.optional() });

const introuvable = () => new NextResponse(null, { status: 404 });
const aller = (cote: "table" | "machine", chemin: string, params: Record<string, string>) => NextResponse.redirect(`${origineDuCote(cote)}${chemin}?${new URLSearchParams(params)}`, 303);
const arreter = (raison: string) => aller("machine", "/descente", { arret: raison });

export async function POST(request: NextRequest) {
  if (!modePoste() || !laMachineEstPrete() || (await coteDeLaRequete()) !== "table") return introuvable();
  const parties = zParties.safeParse((await request.formData()).getAll("partie"));
  if (!parties.success) return NextResponse.json({ error: "Aucune partie à descendre." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return aller("table", "/login", {});
  // La propriété de chaque partie se vérifie à sa lecture (`exportGameSave`).
  const debut = commencer(user.id, [...new Set(parties.data)]);
  const profil = await getOwnProfile(supabase, user.id);
  const billet = tirerUnBillet({ id: user.id, email: user.email ?? "", nom: profil?.display_name ?? "" });
  return aller("machine", "/auth/poste", { billet, vers: `/auth/parties?debut=${debut}` });
}

export async function GET(request: NextRequest) {
  if (!modePoste() || !laMachineEstPrete()) return introuvable();
  const cote = await coteDeLaRequete();
  const params = zParams.safeParse(Object.fromEntries(request.nextUrl.searchParams)).data ?? {};
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (!user) return arreter(cote === "table" && error?.name === "AuthRetryableFetchError" ? "hors-ligne" : "connexion");
  try {
    if (cote === "table") {
      const colis = params.pas && (await servir(supabase, user.id, params.pas));
      return colis ? aller("machine", "/auth/parties", { colis }) : arreter("perimee");
    }
    if (params.debut && travaux.regarder(params.debut)?.userId === user.id) {
      return aller("table", "/auth/regles", { demande: await demanderSesRegles(supabase, user.id), descente: params.debut });
    }
    const travail = params.colis && (await recevoir(supabase, user.id, params.colis));
    return travail ? aller("machine", "/descente", { travail }) : arreter("perimee");
  } catch (erreur) {
    console.error("Descente interrompue", erreur);
    return arreter("echec");
  }
}
