import type { Ability, Skill } from "./abilities";
import { ACTIONS_SRD, outilSrd, type UsageDOutil } from "./actionsSrd";

/**
 * V4-90 — Les tests avec un outil (SRD 5.2.1, « Outils ») en fonctions
 * PURES : un outil maîtrisé ajoute le bonus de maîtrise au test ; si la
 * compétence du test est maîtrisée aussi, le test a l'avantage. Les DD de
 * l'« Utilisation » de chaque outil viennent des données (`actionsSrd.ts`).
 */

/** Une maîtrise d'outil, telle que la fiche la porte : la clé du SRD (`thieves-tools`), ou le nom lu sur un historique (« Outils de voleur », « Thieves' Tools »). */
export function cleDOutil(brut: string): string | null {
  const t = brut
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/^tool:\s*/, "")
    .replace(/^tool-/, "");
  if (outilSrd(t)) return t;
  const slug = t.replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (outilSrd(slug)) return slug;
  return ACTIONS_SRD.outils.find((o) => sansAccent(o.nom) === t.replace(/[’]/g, "'"))?.cle ?? null;
}

const sansAccent = (x: string) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’]/g, "'");

/**
 * Le test avec un outil : le bonus de maîtrise s'ajoute si l'outil est
 * maîtrisé (une seule fois : la maîtrise de la compétence ne s'y ajoute pas
 * en plus, SRD « Outils ») ; l'avantage si l'outil ET la compétence le sont.
 * `bonusDeBase` : le modificateur de caractéristique, sans maîtrise.
 */
export function testAvecOutil(p: { bonusDeBase: number; bonusDeMaitrise: number; outilMaitrise: boolean; competenceMaitrisee: boolean }): { bonus: number; avantage: boolean; sources: { label: string; value: number }[] } {
  const sources = [{ label: "Caractéristique", value: p.bonusDeBase }];
  if (!p.outilMaitrise) return { bonus: p.bonusDeBase, avantage: false, sources };
  return { bonus: p.bonusDeBase + p.bonusDeMaitrise, avantage: p.competenceMaitrisee, sources: [...sources, { label: "Maîtrise de l'outil", value: p.bonusDeMaitrise }] };
}

/** Ce qu'un test avec un outil lit de la fiche. `niveauxDOutil` : sans classe (V5-50). */
export interface FicheQuiOutille {
  abilities: Readonly<Record<Ability, { mod: number }>>;
  toolProficiencies: readonly string[];
  proficiencyBonus: number;
  niveauxDOutil?: Readonly<Record<string, number>>;
}

/**
 * Le test avec cet outil, lu sur la fiche. Sans classe (V5-50), le niveau de la
 * compétence qui apprend l'outil vaut à lui seul : ni caractéristique, ni bonus
 * de maîtrise. L'appelant garde le meilleur de ce test et de la compétence seule.
 */
export function testAvecOutilDe(fiche: FicheQuiOutille & { skills: Readonly<Record<Skill, { proficiency: string }>> }, p: { outil: string; ability: Ability; skill: Skill | null }): ReturnType<typeof testAvecOutil> {
  const formation = p.skill ? fiche.skills[p.skill].proficiency : "none";
  const competenceMaitrisee = formation === "proficient" || formation === "expertise";
  if (!fiche.niveauxDOutil) return testAvecOutil({ bonusDeBase: fiche.abilities[p.ability].mod, bonusDeMaitrise: fiche.proficiencyBonus, outilMaitrise: fiche.toolProficiencies.includes(p.outil), competenceMaitrisee });
  const niveau = fiche.niveauxDOutil[p.outil] ?? 0;
  return { bonus: niveau, avantage: niveau > 0 && competenceMaitrisee, sources: [{ label: "Pratique de l'outil", value: niveau }] };
}

/** Ce qu'un personnage ajoute à un test avec cet outil : sa caractéristique, et sa maîtrise s'il l'a (V4-408). */
export function niveauDeMetier(fiche: FicheQuiOutille, outil: string): number {
  if (fiche.niveauxDOutil) return fiche.niveauxDOutil[outil] ?? 0;
  const carac = outilSrd(outil)?.caracteristique;
  return (carac ? fiche.abilities[carac].mod : 0) + (fiche.toolProficiencies.includes(outil) ? fiche.proficiencyBonus : 0);
}

/** L'usage d'un outil (« crocheter une serrure ») et son DD ; `null` : inconnu. */
export function usageDOutil(outil: string, usage: string): UsageDOutil | null {
  return outilSrd(outil)?.usages.find((u) => u.cle === usage) ?? null;
}

/** Les usages d'un outil qui se testent avec cette compétence (outils de voleur : Escamotage pour crocheter et désamorcer). */
export function usagesParCompetence(outil: string, competence: Skill): UsageDOutil[] {
  return outilSrd(outil)?.usages.filter((u) => u.competence === competence) ?? [];
}

/**
 * V4-185 — ce que coûte, en combat, d'équiper (`enfiler`) ou de ranger un
 * objet : une armure prend des minutes (rien ne se compte sur le tour, le
 * journal le dit), un bouclier l'action Utiliser, le reste (une arme)
 * l'interaction avec un objet. `categorie` : celle de l'armure, `null` si
 * l'objet n'en est pas une.
 */
export function coutDeLEquipement(categorie: "Light" | "Medium" | "Heavy" | "Shield" | null, enfiler: boolean, /** V4-401 (« vite mise ») : le facteur du temps. */ facteur = 1): { kind: "interaction" } | { kind: "action" } | { kind: "minutes"; minutes: number } {
  if (categorie === null) return { kind: "interaction" };
  if (categorie === "Shield") return ACTIONS_SRD.armures.bouclierEnAction ? { kind: "action" } : { kind: "interaction" };
  const table = enfiler ? ACTIONS_SRD.armures.minutesPourEnfiler : ACTIONS_SRD.armures.minutesPourRetirer;
  return { kind: "minutes", minutes: Math.ceil(table[categorie] * facteur) };
}
