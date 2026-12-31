import type { Command, Levy, RegimeDesArmes } from "@/src/core/worldgen/armes";
import type { Poste } from "@/src/core/worldgen/depense";
import type { FinancesDeVille } from "@/src/core/worldgen/financesPresentes";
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

const POSTE_FR: Readonly<Record<Poste, string>> = { guard: "la garde", granaries: "les greniers", roads: "les routes", splendour: "le faste de la cour", dole: "les secours", care: "le soin", childcare: "la garde des enfants" };
const enListe = (l: readonly string[]) => (l.length < 2 ? (l[0] ?? "") : `${l.slice(0, -1).join(", ")} et ${l.at(-1)}`);
/** « Le pouvoir paie la garde et les greniers ; il ne paie plus les routes. L'armée attend sa solde. » Des effets, jamais un trésor. */
export function phraseDeLaDepense(f: FinancesDeVille): string {
  const paye = f.funded.length > 0 ? `Le pouvoir paie ${enListe(f.funded.map((p) => POSTE_FR[p]))}` : "Le pouvoir ne rend rien de ce qu'il prend, hors son armée";
  const coupe = f.cut && f.cut.length > 0 ? ` ; il ne paie plus ${enListe(f.cut.map((p) => POSTE_FR[p]))}` : "";
  return `${paye}${coupe}.${f.unpaid ? " L'armée attend sa solde." : ""}`;
}
/** Qui porte les armes, et la garnison quand la ville a été prise. */
export const phraseDesArmesIci = (f: FinancesDeVille): string => `${phraseDesArmes(f)}${f.garrison ? " La ville est occupée : une garnison du vainqueur la tient." : ""}`;

/** Les axes que le MJ peut écrire dans une capitale, chaque valeur en mots courts. */
export const AXES_DES_FINANCES = {
  base: { heads: "les têtes", land: "la terre", harvest: "la récolte", gates: "les portes et les péages", sales: "les ventes", trades: "les métiers" } satisfies Record<TaxBase, string>,
  form: FORME_FR,
  collector: { agents: "des agents du pouvoir", farmed: "des fermiers d'impôt", houses: "les grandes maisons", communes: "les communes" } satisfies Record<Collector, string>,
  levy: { raised: "des morts ou des créatures", slave_soldiers: "des captifs élevés pour les armes", caste: "une caste", sworn: "des gens liés par serment", mercenaries: "des compagnies louées", paid: "des soldats payés", all_adults: "toute personne adulte", all_free: "toute personne libre" } satisfies Record<Levy, string>,
  command: { paymaster: "le capitaine qu'on paie", order: "un ordre militaire", houses: "les grandes maisons", captains: "des chefs élus ou éprouvés", ruler: "qui règne" } satisfies Record<Command, string>,
} as const;
export type AxeDesFinances = keyof typeof AXES_DES_FINANCES;
