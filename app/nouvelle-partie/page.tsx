import { notFound, redirect } from "next/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { isSuperadmin } from "@/src/server/services/account";
import { listSelectableRulesetsForCurrentUser } from "@/src/server/services/rules";
import { listOwnedWorlds } from "@/src/server/repos/worlds";
import { drawGameSeed } from "@/src/core/worldgen/gameSeed";
import NouvellePartie from "./NouvellePartie";

/**
 * V3.2-91 — L'écran « Nouvelle partie » : le chemin « Jouer en solo » de
 * l'accueil. Trois lectures légères avec la page (docs/CABLAGE.md, C1) : le
 * droit au solo, les rulesets proposables, les mondes que l'on possède.
 */
export default async function NouvellePartiePage() {
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) redirect("/login");
  const [solo, rulesets, mondes] = await Promise.all([isSuperadmin(supabase, user.id), listSelectableRulesetsForCurrentUser(supabase), listOwnedWorlds(supabase, user.id)]);
  // V2-M2 : le solo reste réservé au superadmin ; l'action le revérifie.
  if (!solo) notFound();
  // AG-18 : bases officielles puis rulesets de la personne, jamais les copies propres à un autre monde (comme l'accueil).
  const rulesetsCreation = (rulesets ?? []).filter((r) => r.is_official_base || r.copied_from_ruleset_id === null).map((r) => ({ id: r.id, name: r.name, is_official_base: r.is_official_base }));
  return (
    <div className="h-dvh overflow-y-auto px-4 py-6 font-sans">
      <NouvellePartie rulesets={rulesetsCreation} mondes={mondes} graineInitiale={drawGameSeed()} />
    </div>
  );
}
