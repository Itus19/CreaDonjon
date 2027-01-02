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
import type { Tache } from "@/src/core/saves/synchro";
import { commencer, recevoir, servir, travaux } from "@/src/server/services/descente";

/**
 * V5-74 — descendre des parties solo de la table sur la machine ; V5-5 — trancher
 * entre deux versions qui ont chacune avancé (POST côté machine, `choix`).
 * table (POST, le bouton) → machine (`debut`, la session et la demande des
 * règles) → `/auth/regles` → `/descente`, qui lance chaque pas :
 * le côté qui donne (`pas`) → l'autre (`colis`) → `/descente`.
 * Un pas par chargement de page : un navigateur s'arrête au bout de vingt redirections.
 */
const zParties = z.array(z.uuid()).min(1).max(500);
const zChoix = z.object({ partie: z.uuid(), choix: z.enum(["ici", "table", "deux"]) });
/** Ce que chaque choix fait passer. « Les deux » : la partie en ligne devient une partie à part ici, puis celle d'ici prend sa place en ligne. */
const TACHES: Readonly<Record<z.infer<typeof zChoix>["choix"], readonly Omit<Tache, "id">[]>> = {
  ici: [{ sens: "monter", choix: "fichier" }],
  table: [{ sens: "descendre", choix: "fichier" }],
  deux: [{ sens: "descendre", choix: "copie" }, { sens: "monter", choix: "fichier" }],
};
const zParams = z.object({ debut: zJeton.optional(), pas: zJeton.optional(), colis: zJeton.optional() });

const introuvable = () => new NextResponse(null, { status: 404 });
const aller = (cote: "table" | "machine", chemin: string, params: Record<string, string>) => NextResponse.redirect(`${origineDuCote(cote)}${chemin}?${new URLSearchParams(params)}`, 303);
const arreter = (raison: string) => aller("machine", "/descente", { arret: raison });

export async function POST(request: NextRequest) {
  const cote = await coteDeLaRequete();
  if (!modePoste() || !laMachineEstPrete()) return introuvable();
  const recu = await request.formData();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return aller(cote, "/login", {});
  if (cote === "machine") {
    const voulu = zChoix.safeParse(Object.fromEntries(recu));
    if (!voulu.success) return NextResponse.json({ error: "Choix inconnu." }, { status: 400 });
    return aller("machine", "/descente", { travail: commencer(user.id, TACHES[voulu.data.choix].map((t) => ({ ...t, id: voulu.data.partie }))) });
  }
  const parties = zParties.safeParse(recu.getAll("partie"));
  if (!parties.success) return NextResponse.json({ error: "Aucune partie à descendre." }, { status: 400 });
  // La propriété de chaque partie se vérifie à sa lecture (`exportGameSave`).
  const debut = commencer(user.id, [...new Set(parties.data)].map((id) => ({ id, sens: "descendre" })));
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
    if (params.pas) {
      const colis = await servir(supabase, user.id, params.pas);
      return colis ? aller(cote === "table" ? "machine" : "table", "/auth/parties", { colis }) : arreter("perimee");
    }
    if (cote === "machine" && params.debut && travaux.regarder(params.debut)?.userId === user.id) {
      return aller("table", "/auth/regles", { demande: await demanderSesRegles(supabase, user.id), descente: params.debut });
    }
    const travail = params.colis && (await recevoir(supabase, user.id, params.colis));
    return travail ? aller("machine", "/descente", { travail }) : arreter("perimee");
  } catch (erreur) {
    console.error("Descente interrompue", erreur);
    return arreter("echec");
  }
}
