import { motsDe, type PlanDOuvrage } from "../rules/fabrication";
import type { Assemblage, Ouvrage } from "../rules/fabricationOuvrage";
import { nomCourant } from "../plume/nomDObjet";
import { BASES, type BaseDeButin } from "./bases";
import { factureDuJet, traitConvient, traitsDeLaFacture } from "./objetAssemble";
import type { Provenance } from "./provenance";
import type { Facture, ObjetFait } from "./recette";
import { matiereConvient, matiereCourante, TABLES_DU_BUTIN, type Matiere, type TablesDuButin, type TraitDeFacture } from "./tables";

/**
 * V4-408 (specs/butin-procedural.md §4 et §10) — fabriquer un objet assemblé : la matière et les traits choisis au départ,
 * la facture jetée au dernier jour. Fonctions PURES, qui prolongent `rules/fabrication.ts` : l'outil, les maîtrises et les
 * journées restent celles du SRD ; le temps et le coût se multiplient par la valeur de la matière.
 */

/** Les matières qui vont à cette base, de la plus simple à la plus exigeante. */
export const matieresPour = (base: string, tables: TablesDuButin = TABLES_DU_BUTIN): Matiere[] =>
  [...tables.matieres.values()].filter((m) => matiereConvient(m, base)).sort((a, b) => a.craft_min - b.craft_min || a.value_mult - b.value_mult);

/** Les traits de facture qu'on peut vouloir sur cette base. « Orné » grave un événement du monde : il attend V4-410. */
export const traitsPour = (base: BaseDeButin, tables: TablesDuButin = TABLES_DU_BUTIN): TraitDeFacture[] =>
  [...tables.traits.values()].filter((t) => t.key !== "ornate" && traitConvient(t, base.key, base.arme, base.armure));

/** Au-dessus de ce niveau de métier, une matière ne se vend que là où l'on sait le beau métal. */
const METAL_RARE = 12;

/**
 * Cette matière se vend-elle ici ? Le fer d'étoile, la dépouille d'une bête et la matière altérée ne s'achètent pas : on
 * les trouve. Les métaux rares ne se vendent qu'où leur poids au tirage n'est pas sous l'ordinaire.
 */
export function matiereEnVente(m: Matiere, ici: Pick<Provenance, "matieres">): boolean {
  if (m.goods === null) return false;
  return m.craft_min < METAL_RARE || (ici.matieres.get(m.key) ?? 0) >= m.frequency;
}

/** Ce que la matière coûte et demande de temps, face à la matière courante de la base. */
export const facteurDeMatiere = (m: Matiere, base: string, tables: TablesDuButin = TABLES_DU_BUTIN): number => m.value_mult / tables.matieres.get(matiereCourante(base))!.value_mult;

export type IssueDeLAssemblage = { ok: true; plan: PlanDOuvrage } | { ok: false; raison: string };

/**
 * Le plan d'un objet ordinaire, refait pour la matière et les traits choisis. Une matière qui ne se vend pas s'apporte :
 * elle demande son temps, mais seules les fournitures ordinaires se paient.
 */
export function planAssemble(plan: PlanDOuvrage, make: Assemblage, tables: TablesDuButin = TABLES_DU_BUTIN): IssueDeLAssemblage {
  const base = BASES.get(plan.cle);
  const m = tables.matieres.get(make.material);
  if (!base || plan.genre !== "objet" || !m) return { ok: false, raison: `${plan.nom} ne se fait que d'une façon.` };
  if (!matiereConvient(m, base.key)) return { ok: false, raison: `${plan.nom} ne se fait pas dans cette matière (${m.name}).` };
  const possibles = new Set(traitsPour(base, tables).map((t) => t.key));
  const mauvais = (make.traits ?? []).find((k) => !possibles.has(k));
  if (mauvais) return { ok: false, raison: `${plan.nom} ne peut pas recevoir ce trait (${tables.traits.get(mauvais)?.name ?? mauvais}).` };
  const facteur = facteurDeMatiere(m, base.key, tables);
  return {
    ok: true,
    plan: {
      ...plan,
      nom: nomCourant(plan.nom, { material: m.key }),
      matieresCp: m.goods === null ? plan.matieresCp : Math.max(1, Math.floor(plan.matieresCp * facteur)),
      jours: Math.max(1, Math.ceil(plan.jours * facteur)),
      assemblage: { ...make, matiere: m.name, niveauRequis: m.craft_min },
    },
  };
}

/** Le dernier jour : le dé et le niveau de métier donnent la facture ; `null` : l'ouvrage est raté. */
export const factureDeLOuvrage = (de: number, niveau: number): Facture | null => factureDuJet(de + niveau);

/** L'objet qui sort de l'atelier : la facture dit combien des traits voulus il porte. */
export function objetFini(p: { make: Assemblage; craft: Facture; graine: number; origine?: string; artisan?: string }): ObjetFait {
  const traits = (p.make.traits ?? []).slice(0, traitsDeLaFacture(p.craft));
  return {
    material: p.make.material,
    ...(p.make.material_from ? { material_from: p.make.material_from } : {}),
    craft: p.craft,
    ...(traits.length > 0 ? { traits } : {}),
    ...(p.origine ? { origin: p.origine } : {}),
    ...(p.artisan ? { maker: p.artisan } : {}),
    // V4-407 : qui l'a fait, ou commandé, sait ce qui est écrit dessus.
    ...(p.origine || p.artisan ? { read: true } : {}),
    seed: p.graine >>> 0,
  };
}

/** L'ouvrage raté : tout est à refaire, et la moitié de la matière à racheter. */
export function raterLOuvrage(o: Ouvrage): Ouvrage {
  const perdu = Math.ceil(o.materials_paid_cp / 2);
  return { ...o, progress: 0, materials_paid_cp: o.materials_paid_cp - perdu, ...(perdu > 0 ? { to_pay_cp: perdu } : {}) };
}

/** La matière manquante est rachetée. */
export function racheterLaMatiere(o: Ouvrage): Ouvrage {
  const { to_pay_cp: du = 0, ...reste } = o;
  return { ...reste, materials_paid_cp: o.materials_paid_cp + du };
}

// --- La phrase --------------------------------------------------------------

/** Les mots de chaque matière, sans accent ; « fer d'étoile » se lit avant « fer ». */
const MOTS_DES_MATIERES: readonly (readonly [string, string])[] = [
  ["star_iron", "fer (?:d etoiles?|stellaire|meteorique)"], ["altered", "matiere alteree"], ["beast", "(?:depouille|reste d une? bete)"],
  ["bone", "(?:os|corne|silex)"], ["bronze", "bronze"], ["iron", "fer"], ["steel", "acier"], ["obsidian", "obsidienne"], ["silver", "argent"],
  ["crystal", "cristal"], ["mithral", "mithr[ai]l"], ["adamantine", "adamant(?:ium|ine)"], ["wood", "bois"], ["leather", "cuir"], ["cloth", "(?:etoffe|tissu|drap)"],
];
const MOTS_DES_TRAITS: readonly (readonly [string, string])[] = [
  ["keen", "aceree?s?"], ["balanced", "equilibree?s?"], ["lightened", "allegee?s?"], ["weighted", "lestee?s?"], ["reinforced", "renforcee?s?"], ["fitted", "ajustee?s?"],
  ["quick", "vite mise?s?"], ["hidden", "dissimulee?s?"], ["sure_lock", "mecanique sure"], ["travel", "de voyage"], ["socketed", "a chatons?"],
];

/**
 * La matière et les traits que la phrase nomme : « une épée longue en acier, acérée ». Les mots de la base ne comptent pas
 * (« une armure de cuir »). Trois traits au plus, dans l'ordre où ils sont dits.
 */
export function lireLAssemblage(texte: string, nomDeLaBase: string): { material?: string; traits: string[] } {
  const t = motsDe(texte).replace(motsDe(nomDeLaBase), " ");
  const matiere = MOTS_DES_MATIERES.find(([, mots]) => new RegExp(` (?:en|de|d) ${mots} `).test(t))?.[0];
  const traits = MOTS_DES_TRAITS.flatMap(([cle, mots]) => {
    const ou = t.search(new RegExp(` ${mots} `));
    return ou < 0 ? [] : [{ cle, ou }];
  });
  return { ...(matiere ? { material: matiere } : {}), traits: traits.sort((a, b) => a.ou - b.ou).slice(0, 3).map((x) => x.cle) };
}

/** Le choix écrit comme `lireLAssemblage` le relit : « en acier, acérée et renforcée ». */
export function direLAssemblage(make: Assemblage, tables: TablesDuButin = TABLES_DU_BUTIN): string {
  const m = tables.matieres.get(make.material);
  // « os, corne ou silex » : un seul mot suffit.
  const mot = make.material === "beast" ? "dépouille" : (m?.name ?? make.material).split(",")[0]!;
  const traits = (make.traits ?? []).map((k) => tables.traits.get(k)?.name ?? k);
  return [`en ${mot}`, ...traits].join(", ");
}
