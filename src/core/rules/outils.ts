import type { Skill } from "./abilities";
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

/** L'usage d'un outil (« crocheter une serrure ») et son DD ; `null` : inconnu. */
export function usageDOutil(outil: string, usage: string): UsageDOutil | null {
  return outilSrd(outil)?.usages.find((u) => u.cle === usage) ?? null;
}

/** Les usages d'un outil qui se testent avec cette compétence (outils de voleur : Escamotage pour crocheter et désamorcer). */
export function usagesParCompetence(outil: string, competence: Skill): UsageDOutil[] {
  return outilSrd(outil)?.usages.filter((u) => u.competence === competence) ?? [];
}
