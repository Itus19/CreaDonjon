// V6-19 — répare les fiches de règle déjà en base, sans rejouer tout l'import :
// la CA écrite en JSON brut dans la description des monstres, et le libellé
// « Caracteristiques » sans accent. Essai à blanc par défaut ; les anciennes
// valeurs sont recopiées dans le fichier donné par --sauvegarde avant d'écrire.
//
// Lancement : npx tsx --env-file=.env.local scripts/reparer-fiches-v6-19.ts [--write --sauvegarde=chemin.json]

import { writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { reparerTexteDeCa } from "../lib/import/classeDArmure";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !cle) throw new Error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY doivent etre definies (voir .env.local).");
const supabase = createClient(url, cle, { auth: { persistSession: false } });

const ECRIRE = process.argv.includes("--write");
const SAUVEGARDE = process.argv.find((a) => a.startsWith("--sauvegarde="))?.slice("--sauvegarde=".length);

interface Bloc {
  id: string;
  block_type: string;
  display: { label?: string } & Record<string, unknown>;
  data: { segments?: ({ text?: string } & Record<string, unknown>)[] } & Record<string, unknown>;
}

async function lireBlocs(type: string): Promise<Bloc[]> {
  const blocs: Bloc[] = [];
  for (let debut = 0; ; debut += 1000) {
    const { data, error } = await supabase
      .from("ruleset_entry_blocks")
      .select("id, block_type, display, data")
      .eq("block_type", type)
      .order("id")
      .range(debut, debut + 999);
    if (error) throw new Error(error.message);
    blocs.push(...(data as Bloc[]));
    if (data.length < 1000) return blocs;
  }
}

async function main() {
  if (ECRIRE && !SAUVEGARDE) throw new Error("--write demande aussi --sauvegarde=chemin.json");

  const descriptions = (await lireBlocs("description")).flatMap((bloc) => {
    const segments = bloc.data.segments;
    if (!segments) return [];
    const repares = segments.map((s) => (s.text ? { ...s, text: reparerTexteDeCa(s.text) } : s));
    const change = repares.some((s, i) => s.text !== segments[i].text);
    return change ? [{ avant: bloc, apres: { data: { ...bloc.data, segments: repares } } }] : [];
  });
  const libelles = (await lireBlocs("stat_block"))
    .filter((bloc) => bloc.display.label === "Caracteristiques")
    .map((bloc) => ({ avant: bloc, apres: { display: { ...bloc.display, label: "Caractéristiques" } } }));

  console.log(`Descriptions avec une CA en JSON : ${descriptions.length}`);
  console.log(`Libellés « Caracteristiques » sans accent : ${libelles.length}`);
  if (!ECRIRE) return console.log("Essai à blanc : rien n'a été écrit (--write --sauvegarde=chemin.json).");

  const corrections = [...descriptions, ...libelles];
  writeFileSync(SAUVEGARDE as string, JSON.stringify(corrections.map((c) => c.avant)));
  for (const { avant, apres } of corrections) {
    const { error } = await supabase.from("ruleset_entry_blocks").update(apres).eq("id", avant.id);
    if (error) throw new Error(`${avant.id} : ${error.message}`);
  }
  console.log(`${corrections.length} blocs réparés ; anciennes valeurs dans ${SAUVEGARDE}.`);
}

main().catch((erreur) => {
  console.error(erreur);
  process.exit(1);
});
