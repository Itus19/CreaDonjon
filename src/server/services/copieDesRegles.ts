import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { passage } from "@/lib/poste/passage";
import { coteDuClient } from "@/lib/supabase/cote";
import { ecart, empreinteDeFiche, RIEN_DE_CONNU, rulesetsCopiables, type Connu, type Registre } from "@/src/core/rules/copieDesRegles";
import { getOfficialBaseRulesetId, listOverrideDigests } from "@/src/server/repos/rules";
import {
  ecrireLeRuleset,
  ecrireLesFiches,
  ecrireLesTraductions,
  lireLesBlocs,
  lireLesFiches,
  lireLesRenvois,
  lireLesSurcharges,
  listerLesDatesDesBlocs,
  listerLesFiches,
  listerLesTraductions,
  listerSesRulesets,
  remplacerLesSurcharges,
  retirerLesFiches,
  type LigneBloc,
  type LigneFiche,
  type LigneRenvoi,
  type LigneRuleset,
  type LigneSurcharge,
  type LigneTraduction,
} from "@/src/server/repos/copieDesRegles";
import { ecrireLeRegistre, lireLeRegistre } from "@/src/server/services/registreDesRegles";

/**
 * V5-73 — copier ses règles personnelles sur la machine, en trois requêtes qui
 * ne voient chacune qu'une base (ADR 0238, I6) :
 *
 * 1. `demanderSesRegles` (machine) dit ce qu'elle a déjà ;
 * 2. `preparerSesRegles` (table) lit, sous la RLS de la personne, ce qui a
 *    changé depuis ;
 * 3. `poserSesRegles` (machine) l'écrit, avec les mêmes identifiants.
 *
 * Sens unique : rien ne remonte en ligne. Coût (docs/QUOTAS.md) : à la demande,
 * environ dix lectures en ligne par ruleset, et le texte de ce qui a changé.
 */
type TypedClient = SupabaseClient<Database>;

type Demande = { readonly userId: string; readonly registre: Registre };
type RulesetPrepare = {
  readonly ligne: LigneRuleset;
  /** La base officielle sur laquelle il s'appuie directement ; `null` s'il s'appuie sur un autre des siens. */
  readonly officielle: string | null;
  readonly clesAPrendre: string[];
  readonly clesARetirer: string[];
  readonly surcharges: LigneSurcharge[];
  readonly fichesARetirer: string[];
  readonly fiches: LigneFiche[];
  readonly blocs: LigneBloc[];
  readonly renvois: LigneRenvoi[];
  readonly traductions: LigneTraduction[];
  readonly connu: Connu;
};
type Paquet = { readonly userId: string; readonly rulesets: RulesetPrepare[]; readonly ecartes: number };
export type BilanDeCopie = { readonly rulesets: number; readonly regles: number; readonly ecartes: number };

const demandes = passage<Demande>("regles-demande");
const paquets = passage<Paquet>("regles-paquet");

/** Étape 1, côté machine. Un ruleset supprimé ici depuis la dernière copie se recopie en entier. */
export async function demanderSesRegles(machine: TypedClient, userId: string): Promise<string> {
  const [registre, ici] = await Promise.all([lireLeRegistre(userId), listerSesRulesets(machine, userId)]);
  const presents = new Set(ici.map((r) => r.id));
  return demandes.deposer({ userId, registre: Object.fromEntries(Object.entries(registre).filter(([id]) => presents.has(id))) });
}

async function preparerUnRuleset(table: TypedClient, ligne: LigneRuleset, officielle: string | null, connu: Connu): Promise<RulesetPrepare> {
  const [empreintes, fichesEnLigne, dates] = await Promise.all([listOverrideDigests(table, ligne.id), listerLesFiches(table, ligne.id), listerLesDatesDesBlocs(table, ligne.id)]);
  const blocsParFiche = Map.groupBy(dates, (b) => b.entry_id);
  const nouveau: Connu = {
    regles: Object.fromEntries(empreintes.map((e) => [e.entryKey, e.digest])),
    fiches: Object.fromEntries(fichesEnLigne.map((f) => [f.id, empreinteDeFiche(f, blocsParFiche.get(f.id) ?? [])])),
  };
  const regles = ecart(connu.regles, nouveau.regles);
  const fiches = ecart(connu.fiches, nouveau.fiches);
  const [surcharges, lignes, blocs, renvois, traductions] = await Promise.all([
    lireLesSurcharges(table, ligne.id, regles.prendre),
    lireLesFiches(table, fiches.prendre),
    lireLesBlocs(table, fiches.prendre),
    lireLesRenvois(table, fiches.prendre),
    fichesEnLigne.length > 0 ? listerLesTraductions(table, ligne.id) : Promise.resolve([]),
  ]);
  return { ligne, officielle, clesAPrendre: regles.prendre, clesARetirer: regles.retirer, surcharges, fichesARetirer: fiches.retirer, fiches: lignes, blocs, renvois, traductions, connu: nouveau };
}

export type Preparation = { readonly etat: "prete"; readonly jeton: string } | { readonly etat: "perimee" | "autre-compte" };

/** Étape 2, côté table. */
export async function preparerSesRegles(table: TypedClient, userId: string, jeton: string): Promise<Preparation> {
  const demande = demandes.prendre(jeton);
  if (!demande) return { etat: "perimee" };
  if (demande.userId !== userId) return { etat: "autre-compte" };
  const tous = await listerSesRulesets(table, userId);
  const { copies, ecartes } = rulesetsCopiables(tous, userId);
  const officielles = new Map(tous.filter((r) => r.is_official_base).map((r) => [r.id, r.base_system]));
  const gardes = new Set(copies.map((r) => r.id));
  const rulesets: RulesetPrepare[] = [];
  for (const r of copies) {
    // La source d'une copie qui ne part pas n'existera pas là-bas : le lien tombe, la copie reste entière.
    const ligne = { ...r, copied_from_ruleset_id: r.copied_from_ruleset_id && gardes.has(r.copied_from_ruleset_id) ? r.copied_from_ruleset_id : null };
    rulesets.push(await preparerUnRuleset(table, ligne, officielles.get(r.parent_ruleset_id ?? "") ?? null, demande.registre[r.id] ?? RIEN_DE_CONNU));
  }
  return { etat: "prete", jeton: paquets.deposer({ userId, rulesets, ecartes: ecartes.length }) };
}

/** Étape 3, côté machine. Coupée au milieu, elle se reprend : seul un ruleset entièrement posé entre au registre. */
export async function poserSesRegles(machine: TypedClient, userId: string, jeton: string): Promise<BilanDeCopie | null> {
  if (coteDuClient(machine) !== "machine") throw new Error("Les règles ne se posent que dans la base de la machine.");
  const paquet = paquets.prendre(jeton);
  if (!paquet || paquet.userId !== userId) return null;
  const registre = { ...(await lireLeRegistre(userId)) };
  const regles = new Set<string>();
  for (const r of paquet.rulesets) {
    const parent = r.officielle === null ? r.ligne.parent_ruleset_id : await getOfficialBaseRulesetId(machine, r.officielle);
    if (r.officielle !== null && parent === null) throw new Error(`Les règles officielles « ${r.officielle} » manquent sur cette machine.`);
    await ecrireLeRuleset(machine, { ...r.ligne, parent_ruleset_id: parent });
    await retirerLesFiches(machine, r.fichesARetirer);
    await ecrireLesFiches(machine, r);
    await ecrireLesTraductions(machine, r.traductions);
    await remplacerLesSurcharges(machine, r.ligne.id, [...r.clesAPrendre, ...r.clesARetirer], r.surcharges);
    registre[r.ligne.id] = r.connu;
    await ecrireLeRegistre(userId, registre);
    for (const cle of [...r.clesAPrendre, ...r.clesARetirer, ...r.fichesARetirer, ...r.fiches.map((f) => f.entry_key)]) regles.add(cle);
  }
  return { rulesets: paquet.rulesets.length, regles: regles.size, ecartes: paquet.ecartes };
}
