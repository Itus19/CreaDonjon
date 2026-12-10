// V1-D6 : reconstruit les stat-blocks anglais 2024 des monstres dont la
// donnee en base est en realite sourcee 2014 (source_raw.url contient
// "/2014/" alors que l'entree appartient au ruleset 5.2.1 — voir
// docs/BACKLOG_V1.md V1-D6). Lit data/srd/en-source/srd-5.2.1-en.txt
// (extrait sans -layout : le mode colonnes entrelace les monstres voisins,
// verifie sur le Loup).
//
// Structure du texte (etablie en investigant avant d'ecrire ce script,
// tache "Investiguer la structure de l'annexe des monstres 2024
// anglaise") : DEUX listes alphabetiques distinctes coexistent, "Monsters
// A-Z" (catalogue principal, Aboleth -> Zombie, avec des sous-groupes
// comme "Zombies" contenant Zombie + Ogre Zombie) puis "Animals" (creatures
// mondaines pour forme sauvage/familiers, Ape -> Wolf). Le bornage de zone
// ne suppose donc jamais un ordre alphabetique global : comme
// extract-monster-blocks-fr.ts, on localise chaque monstre par sa position
// physique reelle dans le texte, jamais par un tri suppose.
//
// Lancement : npm run extract:monster-statblocks-en -- [--only entry-key] [--limit N]
// Toujours en dry-run (rapport de couverture) : ecrit uniquement dans
// scripts/data/monster-statblocks-2024-en.json pour relecture manuelle
// avant toute ecriture en base (jamais directe : cf. V1-D6, la table est
// verrouillee pour les rulesets officiels, l'ecriture passera par
// data/srd/srd-2024.json + ingest-srd.ts, les seuls a contourner le verrou).

import { readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { isFooterNoise, parseMonster, TYPE_LINE_RE, type ParsedMonster } from "./lib/statblock-en";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  throw new Error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY doivent etre definies (voir .env.local).");
}
const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const RULESET_5_2_1 = "110d20e9-dd80-4752-a57e-a957601b4eae";
const SOURCE_FILE = "data/srd/en-source/srd-5.2.1-en.txt";
const OUTPUT_FILE = "scripts/data/monster-statblocks-2024-en.json";

const ONLY_KEY = (() => {
  const i = process.argv.indexOf("--only");
  return i >= 0 ? process.argv[i + 1] : undefined;
})();
const limitArg = process.argv.indexOf("--limit");
const LIMIT = limitArg >= 0 ? Number(process.argv[limitArg + 1]) : undefined;
// Retraite tout le bestiaire meme deja corrige — debogage/relecture d'un
// correctif du script uniquement (jamais utile en usage normal, ou seuls
// les monstres encore en 2014 doivent etre retraites).
const FORCE_ALL = process.argv.includes("--force-all");


interface MonsterEntry {
  id: string;
  entry_key: string;
  englishName: string;
}

/**
 * 11 monstres genuinement renommes entre 2014 et 2024 (pas absents, juste
 * introuvables par une recherche sur leur ancien nom anglais) — verifie un
 * par un par lecture directe du texte 2024 avant d'etre inscrits ici,
 * jamais devine par ressemblance de concept (ex. "Quipper" -> "Piranha"
 * ecarte : deux poissons differents, pas une simple reetiquette du meme
 * monstre, contrairement aux onze ci-dessous). V1-D3b, passe "aller
 * plus loin".
 */
const RENAMED_2024: Record<string, string> = {
  androsphinx: "Sphinx of Valor",
  gynosphinx: "Sphinx of Lore",
  shrieker: "Shrieker Fungus",
  "giant-sea-horse": "Giant Seahorse",
  "sea-horse": "Seahorse",
  "cult-fanatic": "Cultist Fanatic",
  veteran: "Warrior Veteran",
  "acolyte-monster": "Priest Acolyte",
  "flying-sword": "Animated Flying Sword",
  "poisonous-snake": "Venomous Snake",
  "giant-poisonous-snake": "Giant Venomous Snake",
};

/**
 * Tous les monstres du ruleset servent de bornes de zone potentielles
 * (`needsFix: false` pour les 3 deja authentiquement 2024, ex. Aboleth) —
 * jamais seulement le sous-ensemble encore en 2014, sinon un monstre deja
 * corrige adjacent a un autre pas encore traite ne bornerait plus rien et
 * laisserait fuir du contenu. Seuls les `needsFix: true` sont effectivement
 * analyses et ecrits dans le rapport.
 */
async function fetchAllMonsters(): Promise<(MonsterEntry & { needsFix: boolean })[]> {
  const all: { id: string; entry_key: string; source_raw: unknown }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("ruleset_entries")
      .select("id, entry_key, source_raw")
      .eq("ruleset_id", RULESET_5_2_1)
      .eq("entry_type", "monster")
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    all.push(...data);
    if (data.length < 1000) break;
  }
  const monsters: (MonsterEntry & { needsFix: boolean })[] = [];
  for (const e of all) {
    const raw = e.source_raw as { url?: unknown; name?: unknown } | null;
    const url = typeof raw?.url === "string" ? raw.url : "";
    const name = typeof raw?.name === "string" ? raw.name : undefined;
    if (!name) continue;
    monsters.push({ id: e.id, entry_key: e.entry_key, englishName: RENAMED_2024[e.entry_key] ?? name, needsFix: url.includes("/2014/") });
  }
  return monsters;
}



async function main() {
  // Le fichier source contient des \r isoles (fins de ligne CRLF ou coupures
  // de mise en page PDF) : sans normalisation, un \r survit au milieu d'une
  // ligne logique reconstruite par join(" ") et casse le "." des regex (qui
  // ne matche jamais un terminateur de ligne, \r inclus) — verifie sur le
  // Squelette, dont les langues se retrouvaient vides a cause d'un \r
  // invisible entre "language" et "but can't speak".
  const raw = readFileSync(SOURCE_FILE, "utf-8").replace(/\r/g, "");
  const allLines = raw.split("\n");

  // ONLY_KEY/LIMIT ne filtrent jamais la liste des cibles utilisee pour le
  // bornage de zone : chaque monstre depend de la position de son voisin
  // suivant dans le texte (meme motif qu'extract-monster-blocks-fr.ts), le
  // retirer avant cette etape fausserait la borne de tous les autres. Meme
  // motif pour needsFix=false (deja corriges par une execution precedente,
  // ex. Aboleth) : reste une borne valide, seulement absent du rapport.
  const allMonstersRaw = await fetchAllMonsters();
  // --only force needsFix=true pour la cible visee, meme deja corrigee par
  // une execution precedente : seul moyen de reanalyser une entree pour
  // verifier un correctif du script (ex. re-verifier druid-monster apres
  // le correctif de fuite de nom, sans redemander a la base de "l'oublier").
  const allMonsters = FORCE_ALL
    ? allMonstersRaw.map((m) => ({ ...m, needsFix: true }))
    : ONLY_KEY
      ? allMonstersRaw.map((m) => (m.entry_key === ONLY_KEY ? { ...m, needsFix: true } : m))
      : allMonstersRaw;
  const targets = allMonsters.filter((m) => m.needsFix);
  console.log(`${targets.length} monstres cibles (donnee 2014 sous ruleset 5.2.1), ${allMonsters.length} au total pour le bornage.`);

  // Localise l'en-tete confirme de chaque monstre : nom isole en debut de
  // ligne, suivi de pres (fenetre de 5 lignes, motif du double en-tete
  // "Nom\n\nNom\nTaille Type, Alignement" observe sur Aboleth) par une
  // vraie ligne de type. Ecarte les mentions du nom en milieu de prose
  // (ex. "the Rat, Riding Horse ... Wolf are recommended").
  const nameLineIndices = new Map<string, number[]>();
  for (let i = 0; i < allLines.length; i++) {
    const t = allLines[i].trim();
    if (t.length === 0) continue;
    if (!nameLineIndices.has(t)) nameLineIndices.set(t, []);
    nameLineIndices.get(t)!.push(i);
  }

  const located: { entry_key: string; name: string; headerLine: number; needsFix: boolean }[] = [];
  const notLocated: string[] = [];
  for (const target of allMonsters) {
    const candidates = nameLineIndices.get(target.englishName) ?? [];
    const confirmedRaw = candidates.filter((idx) => {
      for (let j = idx + 1; j <= Math.min(idx + 5, allLines.length - 1); j++) {
        if (TYPE_LINE_RE.test(allLines[j].trim())) return true;
      }
      return false;
    });
    // Motif du double en-tete observe sur Aboleth/Commoner : le nom du
    // monstre apparait deux fois cote a cote ("Nom" en-tete de page courant,
    // ligne vide, "Nom" titre du bloc de caracteristiques suivi de la ligne
    // de type) — deux candidats confirmes distincts pour un seul et meme
    // monstre, jamais deux monstres reels. Fusionne les candidats separes
    // de 3 lignes au plus, ne garde que le dernier (le plus proche de la
    // ligne de type, donc le vrai debut du bloc).
    const confirmed: number[] = [];
    for (const idx of confirmedRaw) {
      if (confirmed.length > 0 && idx - confirmed[confirmed.length - 1] <= 3) confirmed[confirmed.length - 1] = idx;
      else confirmed.push(idx);
    }
    if (confirmed.length === 1) located.push({ entry_key: target.entry_key, name: target.englishName, headerLine: confirmed[0], needsFix: target.needsFix });
    else if (target.needsFix) {
      if (confirmed.length === 0) notLocated.push(`${target.entry_key} (${target.englishName}) : aucune occurrence confirmee sur ${candidates.length} candidate(s)`);
      else notLocated.push(`${target.entry_key} (${target.englishName}) : ${confirmed.length} occurrences confirmees, ambigu`);
    }
  }
  located.sort((a, b) => a.headerLine - b.headerLine);
  console.log(`${located.filter((l) => l.needsFix).length}/${targets.length} cibles localisees sans ambiguite (${located.length} au total, bornes incluses).`);
  if (notLocated.length > 0) {
    console.log(`\nNon localises (${notLocated.length}${notLocated.length > 40 ? ", liste tronquee" : ""}) :`);
    for (const n of notLocated.slice(0, 40)) console.log(`  - ${n}`);
  }

  const parsed: ParsedMonster[] = [];
  const failures: string[] = [];
  let processed = 0;
  for (let i = 0; i < located.length; i++) {
    const cur = located[i];
    // Les entrees needsFix=false ne servent qu'a borner leurs voisines
    // (deja corrigees par une execution precedente) — jamais reparses.
    if (!cur.needsFix) continue;
    if (LIMIT && !ONLY_KEY && processed >= LIMIT) break;
    processed++;
    let nextLine = i + 1 < located.length ? located[i + 1].headerLine : allLines.length;
    // Motif du double en-tete (voir plus haut, Aboleth/Commoner) : le
    // monstre SUIVANT pre-annonce son nom seul sur une ligne quelques
    // lignes avant sa vraie ligne de type, retenue comme headerLine. Sans
    // ce recul, cette pre-annonce (ex. "Dryad" avant l'entree du Dryade)
    // se fait avaler comme derniere phrase de la description courante —
    // touche 70/280 monstres, verifie sur druid-monster (finissait par
    // "... Moonbeam Dryad"). Recule juste avant la derniere occurrence du
    // nom du monstre suivant trouvee dans les 4 lignes precedentes.
    if (i + 1 < located.length) {
      const nextName = located[i + 1].name;
      for (let j = nextLine - 1; j >= Math.max(cur.headerLine, nextLine - 4); j--) {
        if (allLines[j].trim() === nextName) {
          nextLine = j;
          break;
        }
      }
    }
    const zoneLines = allLines.slice(cur.headerLine, nextLine).filter((l) => !isFooterNoise(l.trim()));
    const result = parseMonster(cur.entry_key, cur.name, zoneLines);
    if (result.error) failures.push(`${cur.entry_key} (${cur.name}) : ${result.error}`);
    else if (result.monster) parsed.push(result.monster);
  }

  console.log(`\n${parsed.length}/${processed} monstres localises analyses avec succes.`);
  console.log(`${failures.length} echecs d'analyse :`);
  for (const f of failures.slice(0, 60)) console.log(`  - ${f}`);
  if (failures.length > 60) console.log(`  ... et ${failures.length - 60} de plus.`);

  const zeroTraitsActions = parsed.filter((m) => m.traits.length === 0 && m.actions.length === 0);
  if (zeroTraitsActions.length > 0) {
    console.log(`\n⚠ ${zeroTraitsActions.length} monstre(s) sans aucun trait ni action (a verifier a la main) :`);
    for (const m of zeroTraitsActions.slice(0, 30)) console.log(`  - ${m.entry_key}`);
  }

  if (ONLY_KEY) {
    const target = parsed.find((m) => m.entry_key === ONLY_KEY);
    if (target) console.log("\n" + JSON.stringify(target, null, 2));
  }

  writeFileSync(OUTPUT_FILE, JSON.stringify(parsed, null, 2), "utf-8");
  console.log(`\nEcrit ${parsed.length} monstres dans ${OUTPUT_FILE} (relecture manuelle avant toute integration).`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
