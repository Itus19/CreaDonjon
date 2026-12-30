import type { Command, Levy, RegimeDesArmes } from "@/src/core/worldgen/armes";
import type { Collector, PorteDuSoin, PrixDuSoin, PublicDuSoin, RegimeFiscal, SoinOffert, TaxBase, TaxForm } from "@/src/core/worldgen/finances";

/**
 * V4-340 (`specs/societes.md` §7.8) — ce qu'on paie dans un pays et à qui, qui
 * porte les armes, et qui soigne, dits en mots. Des faits pour la plume et pour
 * la page de la ville, sans jugement et sans un chiffre de trésor.
 */

const ASSIETTE_FR: Readonly<Record<TaxBase, string>> = {
  heads: "Chaque tête doit l'impôt",
  land: "L'impôt se prend sur la terre",
  harvest: "L'impôt est une part de la récolte",
  gates: "On paie aux portes et aux péages",
  sales: "On paie sur chaque vente",
  trades: "Les métiers paient l'impôt",
};
const FORME_FR: Readonly<Record<TaxForm, string>> = { coin: "en pièces", kind: "en nature", labour: "en journées de travail" };
const PERCEPTEUR_FR: Readonly<Record<Collector, string>> = {
  agents: "ce sont les agents du pouvoir qui perçoivent",
  farmed: "la perception est vendue à des fermiers d'impôt, qui se remboursent sur les gens",
  houses: "les grandes maisons perçoivent, et gardent leur part",
  communes: "chaque commune lève sa part elle-même",
};
/** « On paie aux portes et aux péages, en pièces ; chaque commune lève sa part elle-même. » */
export const phraseDeLImpot = (r: RegimeFiscal): string => `${ASSIETTE_FR[r.base]}, ${FORME_FR[r.form]} ; ${PERCEPTEUR_FR[r.collector]}.`;

const LEVEE_FR: Readonly<Record<Levy, string>> = {
  raised: "Des morts, des créatures ou des choses fabriquées se battent pour ce pays",
  slave_soldiers: "Des captifs élevés pour les armes forment l'armée",
  caste: "On naît pour porter les armes, ou l'on n'en porte pas",
  sworn: "Des gens liés par serment suivent leur maison à la guerre",
  mercenaries: "On loue des compagnies le temps d'une guerre",
  paid: "Des soldats de métier vivent de leur solde",
  all_adults: "Toute personne adulte peut être appelée aux armes",
  all_free: "Toute personne libre à qui l'on permet les armes peut être appelée",
};
const COMMANDEMENT_FR: Readonly<Record<Command, string>> = {
  paymaster: "le capitaine qu'on paie commande",
  order: "un ordre militaire commande",
  houses: "les grandes maisons commandent",
  captains: "des chefs élus ou éprouvés commandent",
  ruler: "qui règne commande",
};
/** « Des soldats de métier vivent de leur solde, et qui règne commande. » */
export const phraseDesArmes = (r: RegimeDesArmes): string => `${LEVEE_FR[r.levy]}, et ${COMMANDEMENT_FR[r.command]}.`;

export const PORTE_DU_SOIN_FR: Readonly<Record<PorteDuSoin, string>> = {
  kin: "les siens",
  healer: "qui fait métier de guérir",
  temple: "le temple",
  school: "l'école de médecine",
  magic: "un sort payant",
};
const PUBLIC_FR: Readonly<Record<PublicDuSoin, string | null>> = { kin: null, payers: null, faithful: "pour ses fidèles", everyone: "pour tout le monde" };

export function direLePrixDuSoin(p: PrixDuSoin): string {
  switch (p.sorte) {
    case "free":
      return "sans rien payer";
    case "days":
      return p.jours === 1 ? "contre un jour de ton train de vie" : `contre ${p.jours} jours de ton train de vie`;
    case "offering":
      return "contre une offrande";
    case "spell":
      return "au prix du sort";
  }
}
/** « Le temple, pour ses fidèles, contre une offrande. » : une porte et son prix, annoncé avant. */
export function phraseDuSoin(s: SoinOffert): string {
  const texte = [PORTE_DU_SOIN_FR[s.porte], PUBLIC_FR[s.pour], direLePrixDuSoin(s.prix)].filter((x) => x !== null).join(", ");
  return `${texte.charAt(0).toUpperCase()}${texte.slice(1)}.`;
}
