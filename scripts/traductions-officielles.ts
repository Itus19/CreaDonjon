// V5-75 — les traductions françaises des règles officielles, dans un fichier suivi par Git.
//
//   exporter : lit la base (des lectures seulement) et écrit data/srd/traductions-fr.json.
//              Coût : 2 requêtes, puis une par tranche de 500 fiches, soit une dizaine.
//   poser    : écrit le fichier dans une base de CETTE machine, après `ingest:srd`.
//              Refuse toute autre adresse.
//
// Lancement : npx tsx --env-file=.env.local scripts/traductions-officielles.ts exporter|poser

import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { idDuRulesetOfficiel } from "./lib/ruleset-officiel";
import { baseDeCetteMachine, ecrire, ranger, SYSTEMES, type FichierDeTraductions } from "../lib/ruleset/traductions";

const FICHIER = resolve(process.cwd(), "data/srd/traductions-fr.json");
const TRANCHE = 500;
const adresse = process.env.NEXT_PUBLIC_SUPABASE_URL;
const cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!adresse || !cle) throw new Error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY doivent être définies (voir .env.local).");
const supabase = createClient(adresse, cle, { auth: { persistSession: false } });

/** Les fiches d'un ruleset officiel, avec leur traduction française s'il y en a une. */
async function lireLesFiches(rulesetId: string) {
  const toutes = [];
  for (let debut = 0; ; debut += TRANCHE) {
    const { data, error } = await supabase
      .from("ruleset_entries")
      .select("id, entry_key, ruleset_entry_translations(locale, name, source, blocks)")
      .eq("ruleset_id", rulesetId)
      .eq("ruleset_entry_translations.locale", "fr")
      .order("entry_key")
      .range(debut, debut + TRANCHE - 1);
    if (error) throw new Error(error.message);
    toutes.push(...data);
    if (data.length < TRANCHE) return toutes;
  }
}

async function exporter(): Promise<void> {
  const fichier: FichierDeTraductions = {};
  for (const systeme of SYSTEMES) {
    // Le seul ruleset lu est l'officiel : une variante n'entre jamais dans le fichier.
    const fiches = await lireLesFiches(await idDuRulesetOfficiel(supabase, systeme));
    const rangees = ranger(fiches.flatMap((f) => f.ruleset_entry_translations.map((t) => ({ entry_key: f.entry_key as string, name: t.name as string, source: t.source as string, blocks: t.blocks as unknown }))));
    fichier[systeme] = rangees.fiches;
    console.log(`${systeme} : ${Object.keys(rangees.fiches).length} fiches traduites sur ${fiches.length}${rangees.ecartees.length ? ` ; écartées : ${rangees.ecartees.join(", ")}` : ""}`);
  }
  writeFileSync(FICHIER, ecrire(fichier));
}

async function poser(): Promise<void> {
  if (!baseDeCetteMachine(adresse!)) throw new Error("Poser remplace les traductions : seulement sur une base de cette machine.");
  const fichier = JSON.parse(readFileSync(FICHIER, "utf8")) as FichierDeTraductions;
  for (const systeme of SYSTEMES) {
    const ids = new Map((await lireLesFiches(await idDuRulesetOfficiel(supabase, systeme))).map((f) => [f.entry_key as string, f.id as string]));
    const traduites = Object.entries(fichier[systeme] ?? {});
    const lignes = traduites.flatMap(([cleDeFiche, t]) => (ids.has(cleDeFiche) ? [{ entry_id: ids.get(cleDeFiche)!, locale: "fr", ...t }] : []));
    for (let i = 0; i < lignes.length; i += TRANCHE) {
      const { error } = await supabase.from("ruleset_entry_translations").upsert(lignes.slice(i, i + TRANCHE), { onConflict: "entry_id,locale" });
      if (error) throw new Error(error.message);
    }
    const absentes = traduites.filter(([k]) => !ids.has(k)).map(([k]) => k);
    console.log(`${systeme} : ${lignes.length} traductions posées sur ${ids.size} fiches${absentes.length ? ` ; sans fiche : ${absentes.join(", ")}` : ""}`);
  }
}

const geste = process.argv[2];
if (geste !== "exporter" && geste !== "poser") throw new Error("Dire « exporter » ou « poser ».");
(geste === "exporter" ? exporter() : poser()).catch((erreur: unknown) => {
  console.error(erreur);
  process.exit(1);
});
