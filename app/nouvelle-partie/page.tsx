import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { peutJouerEnSolo } from "@/src/server/services/account";
import { listSelectableRulesetsForCurrentUser } from "@/src/server/services/rules";
import { listOwnedWorlds } from "@/src/server/repos/worlds";
import { drawGameSeed } from "@/src/core/worldgen/gameSeed";
import NouvellePartie from "./NouvellePartie";

/**
 * V3.2-91 — L'écran « Nouvelle partie » : le chemin « Jouer en solo » de
 * l'accueil. Trois lectures légères avec la page (docs/CABLAGE.md, C1) : le
 * droit au solo, les rulesets proposables, les mondes que l'on possède.
 */
export default async function NouvellePartiePage({ searchParams }: { searchParams: Promise<{ monde?: string | string[] }> }) {
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) redirect("/login");
  const [solo, rulesets, mondes] = await Promise.all([peutJouerEnSolo(supabase, user.id), listSelectableRulesetsForCurrentUser(supabase), listOwnedWorlds(supabase, user.id)]);
  // V2-M2 : le solo reste réservé au superadmin ; l'action le revérifie.
  if (!solo) notFound();
  // V3.2-78 (point 8) : « Recommencer à neuf » préchoisit le monde d'origine, seulement s'il est bien à la personne (sinon, l'écran part de rien).
  const demande = z.string().uuid().safeParse((await searchParams).monde);
  const mondeInitial = demande.success && mondes.some((m) => m.id === demande.data) ? demande.data : null;
  // AG-18 : bases officielles puis rulesets de la personne, jamais les copies propres à un autre monde (comme l'accueil).
  const rulesetsCreation = (rulesets ?? []).filter((r) => r.is_official_base || r.copied_from_ruleset_id === null).map((r) => ({ id: r.id, name: r.name, is_official_base: r.is_official_base }));
  const parDefaut = (rulesets ?? []).find((r) => r.is_official_base && r.base_system === "dnd_srd_52")?.id ?? rulesetsCreation[0]?.id ?? null;
  return (
    <div className="h-dvh overflow-y-auto px-4 py-6 font-sans">
      <NouvellePartie rulesets={rulesetsCreation} rulesetParDefaut={parDefaut} mondes={mondes} graineInitiale={drawGameSeed()} mondeInitial={mondeInitial} />
    </div>
  );
}
