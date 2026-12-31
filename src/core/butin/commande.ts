import { SeededRng } from "../dice/rng";
import { motsDe, trouverParLeNom } from "../rules/fabrication";
import { FABRICATION_SRD } from "../rules/fabricationSrd";
import type { Assemblage, CommandeDAtelier } from "../rules/fabricationOuvrage";
import { deriveSeed } from "../worldgen/seed";
import { BASES, type BaseDeButin } from "./bases";
import { factureDuJet, traitsDeLaFacture, valeurDe } from "./objetAssemble";
import { facteurDeMatiere, lireLAssemblage, matiereEnVente, objetFini, traitsPour } from "./ouvrage";
import { tirerUnArtisan, type Provenance } from "./provenance";
import type { Facture } from "./recette";
import { matiereConvient, matiereCourante, TABLES_DU_BUTIN, type TablesDuButin } from "./tables";

/**
 * V4-408 (specs/butin-procedural.md §10) — commander un objet à un atelier de la ville : il le fait au niveau de ses
 * artisans, dans un délai, payé d'avance. Fonctions PURES.
 */

/**
 * Le niveau de l'atelier de ce métier dans cette ville, toujours le même : autour de l'ordinaire de la ville, et parfois un
 * maître. Le savoir se demande à sa porte ; il ne dépend jamais du personnage.
 */
export const niveauDeLAtelier = (graineDeLaVille: number, outil: string, ici: Pick<Provenance, "niveau" | "maitres">): number =>
  tirerUnArtisan(ici, new SeededRng(deriveSeed(graineDeLaVille >>> 0, "atelier", outil)));

/** Ce que l'atelier promet : un ouvrage moyen de sa main (10 au dé). Une pièce ratée, il la refait. */
export const facturePromise = (niveau: number): Facture => factureDuJet(10 + niveau) ?? "crude";

/** Un atelier a plusieurs mains, et d'autres ouvrages en cours. */
const MAINS = 3;
const DELAI_MIN = 2;

export interface Devis {
  craft: Facture;
  prixCp: number;
  /** Les jours avant que l'objet soit prêt. */
  delai: number;
  make: Assemblage;
}

/** Le devis d'un atelier, ou la raison pour laquelle il ne prend pas la commande. `prixCp` : le prix de la base au ruleset. */
export function devisDeLAtelier(p: { base: BaseDeButin; prixCp: number; make: Assemblage; niveau: number; ici: Pick<Provenance, "matieres"> }, tables: TablesDuButin = TABLES_DU_BUTIN): { ok: true; devis: Devis } | { ok: false; raison: string } {
  const m = tables.matieres.get(p.make.material);
  if (!m || !matiereConvient(m, p.base.key)) return { ok: false, raison: `${p.base.nom} ne se fait pas dans cette matière` };
  if (!matiereEnVente(m, p.ici)) return { ok: false, raison: `aucun atelier d'ici n'a de quoi : cette matière (${m.name}) ne s'y vend pas` };
  if (m.craft_min > p.niveau) return { ok: false, raison: `personne ici ne sait travailler cette matière (${m.name})` };
  const possibles = new Set(traitsPour(p.base, tables).map((t) => t.key));
  const craft = facturePromise(p.niveau);
  const traits = (p.make.traits ?? []).filter((k) => possibles.has(k)).slice(0, traitsDeLaFacture(craft));
  const make: Assemblage = { material: m.key, ...(traits.length > 0 ? { traits } : {}) };
  const prixCp = valeurDe({ id: "devis", qty: 1, ref: { kind: "rule", key: p.base.key }, made: objetFini({ make, craft, graine: 0 }) }, p.prixCp, tables);
  const jours = (p.prixCp / FABRICATION_SRD.cpParJour) * facteurDeMatiere(m, p.base.key, tables);
  return { ok: true, devis: { craft, prixCp, delai: Math.max(DELAI_MIN, Math.ceil(jours / MAINS)), make } };
}

/** Où en est une commande, vue d'ici et aujourd'hui. */
export function etatDeLaCommande(c: Pick<CommandeDAtelier, "ready_day" | "site_id">, jour: number, siteId: string | null): "prete" | "ailleurs" | "attente" {
  return jour < c.ready_day ? "attente" : c.site_id === siteId ? "prete" : "ailleurs";
}

// --- La phrase --------------------------------------------------------------

export type CommandeLue = { kind: "passer"; base: BaseDeButin; make: Assemblage } | { kind: "retirer" };

const COMMANDER = / (?:commande|commander|passe commande|passer commande|fais faire|faire faire|fais forger|faire forger|fais fabriquer|faire fabriquer) /;
const A_L_ATELIER = / (?:atelier|ateliers|artisan|artisane|artisans|artisanat|forge|forgeron|forgeronne|armurier|armuriere|sur mesure) /;
const RETIRER = / (?:recupere|recuperer|retire|retirer|chercher|reprends|reprendre|prends|prendre) (?:ma|mes|la|les) commandes? /;
const LISTE_DES_BASES = [...BASES.values()].map((b) => ({ b, noms: [b.nom] }));

/**
 * « Je commande une épée longue en acier à la forge », « je fais faire une cotte de mailles », « je retire ma commande ».
 * Sans atelier, matière ni trait, « je commande une dague » reste un achat à l'étal : `null`.
 */
export function lireCommandeDAtelier(texte: string): CommandeLue | null {
  const t = motsDe(texte);
  if (RETIRER.test(t)) return { kind: "retirer" };
  const verbe = COMMANDER.exec(t);
  if (!verbe) return null;
  const suite = t.slice(verbe.index + verbe[0].length - 1);
  const base = trouverParLeNom(suite, LISTE_DES_BASES)?.b;
  if (!base) return null;
  const lu = lireLAssemblage(suite, base.nom);
  if (!verbe[0].includes(" fai") && !A_L_ATELIER.test(suite) && !lu.material && lu.traits.length === 0) return null;
  return { kind: "passer", base, make: { material: lu.material ?? matiereCourante(base.key), ...(lu.traits.length > 0 ? { traits: lu.traits } : {}) } };
}
