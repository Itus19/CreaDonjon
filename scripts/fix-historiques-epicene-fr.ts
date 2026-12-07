// V3.2-210 : les paragraphes de présentation des quatre historiques du SRD
// (traduction française, bloc `description`) s'accordent au masculin
// (« penché », « bercé », « façonné », « quitté », « ceux qui »). Or l'interface
// s'écrit en tournures épicènes (CLAUDE.md). Chaque phrase fautive est
// remplacée par une tournure qui ne s'accorde pas ; le sens reste le même.
//
// Correction par CLÉ d'entrée et par fragment exact : un fragment absent est
// déjà corrigé (ou le texte a changé) et n'est pas touché. À blanc par défaut ;
// `--write` écrit. Ne touche que la traduction française, jamais la règle.
//
// Lancement : npx tsx --env-file=.env.local scripts/fix-historiques-epicene-fr.ts [--write]

import { createClient } from "@supabase/supabase-js";

const RULESET_ID = "110d20e9-dd80-4752-a57e-a957601b4eae"; // SRD 5.2.1

export const CORRECTIONS: Record<string, readonly (readonly [string, string])[]> = {
  sage: [
    ["penché sur des ouvrages poussiéreux, dans une bibliothèque", "au milieu d'ouvrages poussiéreux, dans une bibliothèque"],
    ["plus que la plupart de ceux qui vous entouraient", "plus que la plupart des gens qui vous entouraient"],
  ],
  acolyte: [
    ["bercé par les chants et les rites", "au son des chants et des rites"],
    ["Cette dévotion vous a façonné :", "Cette dévotion a forgé votre caractère :"],
  ],
  criminal: [["pas même à ceux qu'on appelle amis", "pas même aux gens qu'on appelle amis"]],
  soldier: [
    ["ont fait de vous quelqu'un de différent", "ont fait de vous une autre personne"],
    ["compter sur ceux qui combattaient à vos côtés", "compter sur celles et ceux qui combattaient à vos côtés"],
    ["Le métier des armes vous a quitté depuis, mais ses réflexes et ses souvenirs, eux, ne vous ont jamais abandonné.", "Le métier des armes est derrière vous, mais ses réflexes et ses souvenirs vous accompagnent toujours."],
  ],
};

/** Applique les corrections d'une fiche ; rend le texte et le nombre de fragments remplacés. */
export function corriger(texte: string, regles: readonly (readonly [string, string])[]): { texte: string; remplaces: number } {
  let resultat = texte;
  let remplaces = 0;
  for (const [ancien, nouveau] of regles) {
    if (resultat.includes(ancien)) {
      resultat = resultat.replace(ancien, nouveau);
      remplaces++;
    }
  }
  return { texte: resultat, remplaces };
}

type Blocs = { description?: { segments?: { text?: string }[] } } & Record<string, unknown>;

async function main() {
  const ecrire = process.argv.includes("--write");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !cle) throw new Error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY doivent être définies.");
  const supabase = createClient(url, cle, { auth: { persistSession: false } });

  for (const [entryKey, regles] of Object.entries(CORRECTIONS)) {
    const { data: entree, error } = await supabase.from("ruleset_entries").select("id").eq("ruleset_id", RULESET_ID).eq("entry_key", entryKey).maybeSingle();
    if (error) throw new Error(`${entryKey} : ${error.message}`);
    if (!entree) throw new Error(`${entryKey} : fiche introuvable.`);
    const { data: trad, error: erreurLecture } = await supabase.from("ruleset_entry_translations").select("blocks").eq("entry_id", entree.id).eq("locale", "fr").maybeSingle();
    if (erreurLecture) throw new Error(`${entryKey} : ${erreurLecture.message}`);
    if (!trad) throw new Error(`${entryKey} : pas de traduction française.`);
    const blocs = (trad.blocks ?? {}) as Blocs;
    const segments = blocs.description?.segments ?? [];
    const ancien = segments.map((s) => s.text ?? "").join("\n");
    const { texte, remplaces } = corriger(ancien, regles);
    if (remplaces === 0) {
      console.log(`[déjà juste] ${entryKey}`);
      continue;
    }
    console.log(`${ecrire ? "[écrit]" : "[à écrire]"} ${entryKey} : ${remplaces}/${regles.length} fragment(s)`);
    if (!ecrire) continue;
    const { error: erreurEcriture } = await supabase
      .from("ruleset_entry_translations")
      .update({ blocks: { ...blocs, description: { ...blocs.description, segments: [{ text: texte }] } } })
      .eq("entry_id", entree.id)
      .eq("locale", "fr");
    if (erreurEcriture) throw new Error(`${entryKey} : ${erreurEcriture.message}`);
  }
  if (!ecrire) console.log("\nÀ blanc : relancer avec --write pour écrire.");
}

if (process.argv[1]?.endsWith("fix-historiques-epicene-fr.ts")) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
