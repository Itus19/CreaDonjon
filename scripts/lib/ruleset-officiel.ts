import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * L'identifiant d'un ruleset officiel, lu en base. Il est tiré à l'import,
 * donc différent sur chaque base : un script qui le porte en dur n'écrit que
 * dans la base en ligne, et échoue sur une base neuve (V5-3).
 */
export async function idDuRulesetOfficiel(supabase: SupabaseClient, baseSystem: "dnd_srd_51" | "dnd_srd_52"): Promise<string> {
  const { data, error } = await supabase.from("rulesets").select("id").eq("is_official_base", true).eq("base_system", baseSystem).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error(`Aucun ruleset officiel ${baseSystem} en base. Lancer \`npm run ingest:srd\` d'abord.`);
  return data.id as string;
}
