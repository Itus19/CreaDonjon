// V3.1-214 (ADR 0100) — le rapport de couverture de l'officiel SRD 5.2.
//
// Lecture seule : ce script n'écrit rien en base, seulement docs/couverture-srd.md.
// Le calcul vit dans src/core/rules/coverage.ts et coverageReport.ts (purs, testés).
//
// Coût (QUOTAS) : environ 2 requêtes pour les rulesets, une par tranche de 1 000
// fiches (quelques unités), puis, par lot de 300 fiches, une requête de noms français
// et une ou plusieurs de blocs (plafond de 1 000 lignes par requête : on pagine).
// Pour environ 1 300 fiches : de l'ordre de 40 à 60 requêtes de lecture au total.
// À lancer à la main seulement, une fois après un ticket de données : jamais dans
// l'app, jamais dans les tests, jamais en boucle.
//
// Lancement : npx tsx --env-file=.env.local scripts/couverture-srd.ts
//
// V4-197 — `--ruleset=<id>` relève une variante (ruleset personnel) au lieu du SRD : ses fiches,
// avec ses surcharges appliquées (les aptitudes saisies à la main vivent en `add_entry` + `add_block`),
// et chaque aptitude rattachée à la sous-classe qui la cite. Le rapport nomme des règles hors SRD :
// il s'écrit hors de Git, dans `data/personnel/` (specs/ruleset-personnel.md §3.4). Coût : celui
// du SRD pour les fiches de la variante, plus une lecture de ses surcharges.

import { mkdirSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { assembleCoverage, formatCoverageReport, type ReportEntry } from "../src/core/rules/coverageReport";
import { applyOverrides, type OverrideAction, type OverrideInput, type ResolvableBlock, type ResolvableEntry } from "../src/core/rules/resolve";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  throw new Error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY doivent être définies (voir .env.local).");
}
const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const PAGE = 1000;
const LOT = 300;
const COMMANDE = "npx tsx --env-file=.env.local scripts/couverture-srd.ts";
const SORTIE = new URL("../docs/couverture-srd.md", import.meta.url);
const VARIANTE = process.argv.find((a) => a.startsWith("--ruleset="))?.slice("--ruleset=".length);

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const identifiant = (nom: string): string =>
  nom
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

interface FicheLue {
  id: string;
  entry_key: string;
  entry_type: string;
  source_raw: unknown;
}

async function lireFiches(rulesetId: string): Promise<FicheLue[]> {
  const fiches: FicheLue[] = [];
  for (let debut = 0; ; debut += PAGE) {
    const { data, error } = await supabase
      .from("ruleset_entries")
      .select("id, entry_key, entry_type, source_raw")
      .eq("ruleset_id", rulesetId)
      .order("entry_key")
      .range(debut, debut + PAGE - 1);
    if (error) throw new Error(`Lecture des fiches : ${error.message}`);
    fiches.push(...data);
    if (data.length < PAGE) break;
  }
  return fiches;
}

function parLots<T>(items: readonly T[], taille: number): T[][] {
  const lots: T[][] = [];
  for (let i = 0; i < items.length; i += taille) lots.push(items.slice(i, i + taille));
  return lots;
}

async function main(): Promise<void> {
  const requete = supabase.from("rulesets").select("id, name");
  const { data: rulesets, error: errRulesets } = VARIANTE
    ? await requete.eq("id", VARIANTE)
    : await requete.eq("base_system", "dnd_srd_52").eq("is_official_base", true);
  if (errRulesets) throw new Error(`Lecture des rulesets : ${errRulesets.message}`);
  if (rulesets.length !== 1) throw new Error(VARIANTE ? `Ruleset ${VARIANTE} introuvable.` : `Un seul ruleset officiel SRD 5.2 attendu, ${rulesets.length} trouvés.`);
  const ruleset = rulesets[0];
  console.log(`Ruleset : ${ruleset.name}`);

  const fiches = await lireFiches(ruleset.id);
  console.log(`${fiches.length} fiches lues.`);

  const noms = new Map<string, string>();
  const blocs = new Map<string, { block_type: string; data: unknown }[]>();
  for (const lot of parLots(
    fiches.map((f) => f.id),
    LOT,
  )) {
    const { data: tr, error: errTr } = await supabase
      .from("ruleset_entry_translations")
      .select("entry_id, name")
      .eq("locale", "fr")
      .in("entry_id", lot);
    if (errTr) throw new Error(`Lecture des noms : ${errTr.message}`);
    for (const t of tr) noms.set(t.entry_id, t.name);

    for (let debut = 0; ; debut += PAGE) {
      const { data, error } = await supabase
        .from("ruleset_entry_blocks")
        .select("entry_id, block_type, data")
        .in("entry_id", lot)
        .order("entry_id")
        .order("display_order")
        .range(debut, debut + PAGE - 1);
      if (error) throw new Error(`Lecture des blocs : ${error.message}`);
      for (const b of data) {
        const liste = blocs.get(b.entry_id) ?? [];
        liste.push({ block_type: b.block_type, data: b.data });
        blocs.set(b.entry_id, liste);
      }
      if (data.length < PAGE) break;
    }
  }

  let entrees: ReportEntry[] = fiches.map((f) => ({
    id: f.id,
    key: f.entry_key,
    type: f.entry_type,
    name: noms.get(f.id) ?? f.entry_key,
    sourceRaw: f.source_raw,
    blocks: blocs.get(f.id) ?? [],
  }));
  if (VARIANTE) entrees = await avecSurcharges(ruleset.id, entrees);

  const date = new Date().toISOString().slice(0, 10);
  if (VARIANTE) {
    const dossier = new URL("../data/personnel/", import.meta.url);
    mkdirSync(dossier, { recursive: true });
    const sortie = new URL(`couverture-${identifiant(ruleset.name)}.md`, dossier);
    const commande = `${COMMANDE} --ruleset=${ruleset.id}`;
    writeFileSync(sortie, formatCoverageReport(assembleCoverage(entrees), date, commande, `Couverture de « ${ruleset.name} »`));
    console.log(`${sortie.pathname} écrit (hors de Git).`);
    return;
  }
  writeFileSync(SORTIE, formatCoverageReport(assembleCoverage(entrees), date, COMMANDE));
  console.log("docs/couverture-srd.md écrit.");
}

/**
 * V4-197 — les surcharges de la variante, appliquées par `applyOverrides` (le noyau qui sert déjà
 * la résolution). Une aptitude ajoutée par surcharge n'a pas de `source_raw` : on lui en écrit un
 * minimal (`subclass.index`, `level`) d'après la sous-classe qui la cite, pour que le relevé la range.
 */
async function avecSurcharges(rulesetId: string, entrees: ReportEntry[]): Promise<ReportEntry[]> {
  const { data, error } = await supabase
    .from("ruleset_overrides")
    .select("entry_key, block_type, action, payload, patch, created_at")
    .eq("ruleset_id", rulesetId)
    .order("created_at");
  if (error) throw new Error(`Lecture des surcharges : ${error.message}`);
  const parCle = new Map<string, OverrideInput[]>();
  const nomDe = new Map<string, string>();
  for (const o of data) {
    const p = estObjet(o.payload) ? o.payload : {};
    if ((o.action === "add_entry" || o.action === "replace_entry") && typeof p.name === "string") nomDe.set(o.entry_key, p.name);
    const payload: unknown =
      o.action === "add_entry" || o.action === "replace_entry"
        ? ({ entry_key: o.entry_key, entry_type: typeof p.entry_type === "string" ? p.entry_type : "", blocks: Array.isArray(p.blocks) ? p.blocks : [] } satisfies ResolvableEntry)
        : o.action === "add_block" || o.action === "replace_block"
          ? ({ block_type: o.block_type ?? "", data: p.data, display: p.display, display_order: typeof p.display_order === "number" ? p.display_order : 0 } satisfies ResolvableBlock)
          : o.payload;
    const liste = parCle.get(o.entry_key) ?? [];
    liste.push({ block_type: o.block_type, action: o.action as OverrideAction, payload, patch: o.patch });
    parCle.set(o.entry_key, liste);
  }

  const resultat: ReportEntry[] = [];
  const vues = new Set<string>();
  for (const e of entrees) {
    vues.add(e.key);
    const surcharges = parCle.get(e.key);
    if (!surcharges) {
      resultat.push(e);
      continue;
    }
    const base: ResolvableEntry = { entry_key: e.key, entry_type: e.type, blocks: e.blocks.map((b, i) => ({ ...b, display: null, display_order: i })) };
    const r = applyOverrides(base, surcharges);
    if (!r || r.disabled) continue;
    resultat.push({ ...e, name: nomDe.get(e.key) ?? e.name, blocks: r.blocks.map((b) => ({ block_type: b.block_type, data: b.data })) });
  }
  const ajoutees: ReportEntry[] = [];
  for (const [cle, surcharges] of parCle) {
    if (vues.has(cle)) continue;
    const r = applyOverrides(null, surcharges);
    if (!r || r.disabled || !r.entry_type) continue;
    ajoutees.push({ id: cle, key: cle, type: r.entry_type, name: nomDe.get(cle) ?? cle, sourceRaw: null, blocks: r.blocks.map((b) => ({ block_type: b.block_type, data: b.data })) });
  }

  // Une aptitude ajoutée par surcharge se range sous la sous-classe qui la cite.
  const citees = new Map<string, { subclass: string; level: number; classe: unknown }>();
  for (const e of [...resultat, ...ajoutees]) {
    if (e.type !== "subclass") continue;
    const bloc = e.blocks.find((b) => b.block_type === "subclass_features")?.data;
    const refs = estObjet(bloc) && Array.isArray(bloc.features) ? bloc.features : [];
    const classe = estObjet(e.sourceRaw) ? e.sourceRaw.class : undefined;
    for (const f of refs) if (estObjet(f) && typeof f.feature === "string" && typeof f.level === "number") citees.set(f.feature, { subclass: e.key, level: f.level, classe });
  }
  for (const e of ajoutees) {
    const c = citees.get(e.key);
    resultat.push(c ? { ...e, sourceRaw: { subclass: { index: c.subclass }, level: c.level, class: c.classe } } : e);
  }
  return resultat;
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
