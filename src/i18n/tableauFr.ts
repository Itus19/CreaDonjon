import type { FormeDeMaison } from "@/src/core/worldgen/guilde";
import type { GenreDeBande } from "@/src/core/worldgen/bandes";
import type { AvisDuComptoir } from "@/src/core/rules/rangs";
import { nomDeLaBande } from "@/src/i18n/bandesFr";
import { nomEnPhrase } from "@/src/i18n/quetesFr";
import fr from "@/messages/fr.json";

/** V4-353 — Les mots du tableau de quêtes : titres, étapes, et le fait que chaque affiche cite. Épicène. */
export const elider = (nom: string) => (/^[aeiouyàâäéèêëîïôöùûüœæh]/i.test(nom) ? `d'${nom}` : `de ${nom}`);
const premiere = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const jours = (n: number) => (n <= 1 ? "une journée de marche" : `${n} jours de marche`);

export const nomDuRang = (cle: keyof typeof fr.solo.guilde.rangs.letters, jeu: keyof typeof fr.solo.guilde.rangs = "letters"): string => fr.solo.guilde.rangs[jeu][cle];

const MENACE_FR = ["des signes que personne n'explique", "des gens y ont déjà laissé la vie", "les routes en sont coupées", "le lieu est tenu pour perdu"] as const;

export const AFFICHES_FR = {
  threat: { titre: (nom: string) => nom, fait: (ville: string, etape: number) => `À ${ville}, ${MENACE_FR[etape] ?? MENACE_FR[0]}, et la ville a promis une prime.` },
  call: { titre: (ville: string) => `Appel aux armes pour ${ville}`, fait: (ville: string) => `${ville} est tenue pour perdue : tous les rangs sont appelés.` },
  remedes: { titre: (ville: string) => `Des remèdes pour ${ville}`, fait: (ville: string) => `Une épidémie court à ${ville}, et qui soigne n'a plus de quoi soigner.` },
  bounty_band: {
    titre: (g: GenreDeBande, chef: string) => `Prime sur ${nomDeLaBande(g, chef)}`,
    fait: (g: GenreDeBande, chef: string, vers: readonly string[]) => `${majuscule(nomDeLaBande(g, chef))} tient la route${vers.length > 0 ? ` ${elider(vers[0]!)}` : ""}.`,
    briser: (chef: string) => `Disperser la bande, ou mettre ${chef} hors d'état de la mener`,
  },
  escort: { titre: (vers: string) => `Mener un convoi à ${vers}`, fait: (denree: string, vers: string, bande: boolean) => `Un accord fait passer ${denree} jusqu'à ${vers}${bande ? ", et la route n'est pas sûre" : ""}.`, arriver: (vers: string) => `Mener le convoi jusqu'à ${vers}` },
  survey: { titre: (lieu: string) => `Reconnaître ${lieu}`, fait: (lieu: string, n: number) => `On parle d'un lieu, « ${lieu} », à ${jours(n)} : personne n'en a rapporté de quoi en dresser le plan.`, aller: (lieu: string) => `Se rendre sur place (${lieu})` },
  descent: { titre: (lieu: string, n: number) => `Descendre au niveau ${n} : ${lieu}`, fait: (lieu: string, n: number) => `« ${lieu} », à ${jours(n)}, se repeuple aussi vite qu'on le vide. La ville paie qui en rapporte des nouvelles, un niveau après l'autre.`, descendre: (lieu: string, n: number) => `Atteindre le niveau ${n} (${lieu})` },
  hunt: { titre: (bete: string) => `Une bête sur les troupeaux : ${premiere(bete)}`, fait: (bete: string) => `Les prédateurs ne manquent pas dans ce pays, et les troupeaux en paient leur part : on accuse la même bête (${premiere(bete)}).`, preuve: (bete: string) => `Rapporter la peau de la bête (${premiere(bete)})` },
  gather: { titre: (plante: string, pour: string) => `Trouver : ${premiere(plante)}, pour ${nomEnPhrase(pour)}`, fait: (plante: string) => `Il n'en vient presque plus au marché (${premiere(plante)}), et il en pousse dans le pays.`, trouver: (plante: string) => `Cueillir ce qu'il faut (${premiere(plante)})` },
  missing: { titre: (qui: string) => `Personne disparue : ${qui}`, fait: (qui: string) => `On a enlevé quelqu'un des siens à une maison d'ici : ${qui}.`, trouver: (qui: string) => `Retrouver ${qui} et lui parler` },
  inquiry: { titre: (qui: string) => `Une enquête discrète pour ${nomEnPhrase(qui)}`, fait: (qui: string) => `${majuscule(qui)} craint qu'on ne trame quelque chose, et a de quoi payer qui le tirera au clair.`, etapes: ["Découvrir ce qui se trame", "Trouver qui est derrière", "Y mettre fin"] },
  delivery: { titre: (vers: string) => `Un pli pour ${nomEnPhrase(vers)}`, fait: (de: string, vers: string) => `${majuscule(de)} a de la famille au loin (${vers}) et cherche qui porter son pli.`, pli: (vers: string) => `Pli cacheté pour ${nomEnPhrase(vers)}`, remettre: (vers: string) => `Remettre le pli à ${nomEnPhrase(vers)}` },
  guard: { titre: (quoi: string, ville: string) => `Garder ${quoi} ${elider(ville)}`, fait: (quoi: string) => `On attend du monde pour ${quoi}, et des bras pour y tenir l'ordre.`, tenir: "Rester en ville jusqu'à la fin" },
  rescue: { titre: (nom: string) => `Sans nouvelles : ${nom}`, fait: (nom: string, titre: string) => `La compagnie « ${nom} » est partie pour « ${titre} » et n'est pas rentrée.`, trouver: (nom: string) => `Retrouver qui reste de la compagnie « ${nom} »` },
} as const;
function majuscule(t: string): string {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export const DENREE_DU_CONVOI_FR = { grain: "du grain", salt: "du sel", iron: "du fer", timber: "du bois" } as const;
export const RENDRE_COMPTE_FR = (ville: string) => `Revenir à ${ville} en rendre compte`;
export const FETES_FR = { foire: "la foire", pelerinage: "le pèlerinage" } as const;
/** `cache` : une guilde interdite. */
export type LieuDuTableau = FormeDeMaison | "cache";
const LE_LIEU_FR: Readonly<Record<LieuDuTableau, string>> = { cache: "sous le manteau", board: "au panneau", counter: "au comptoir de la guilde", hall: "à la salle de la guilde" };

const AVIS_FR: Readonly<Record<AvisDuComptoir, string>> = {
  ok: "",
  au_dessus: "On prévient le personnage : c'est un rang au-dessus du sien.",
  a_court_de_bras: "On prévient le personnage : pour cette quête, il est à court de bras.",
  refus_rang: "Le comptoir la refuse au personnage : elle est trop au-dessus de son rang.",
  refus_epreuve: "Le comptoir la refuse au personnage : après deux échecs, il lui faut d'abord une quête plus simple.",
};
export const avisEnMots = (a: AvisDuComptoir): string => AVIS_FR[a];

export const GUILDE_FR = {
  tableau: (lieu: LieuDuTableau, affiches: readonly string[]) =>
    lieu === "cache"
      ? affiches.length === 0 ? "Rien ne passe sous le manteau en ce moment." : `On fait passer au personnage, sous le manteau, ce que la guilde interdite affiche encore : ${affiches.join(" ; ")}.`
      : affiches.length === 0 ? `Il n'y a rien d'affiché ${LE_LIEU_FR[lieu]}.` : `Le personnage lit ce qui est affiché ${LE_LIEU_FR[lieu]} : ${affiches.join(" ; ")}.`,
  /** Le titre de la carte. */
  surPlace: (lieu: LieuDuTableau, ville: string) => `${majuscule(LE_LIEU_FR[lieu])}, à ${ville}`,
  reste: (n: number) => (n <= 1 ? "à finir avant demain" : `à finir en ${n} jours`),
  /** Ce que le bouton « Décrocher » écrit : `litUnPanneau` et `afficheNommee` la relisent. */
  decrocher: (titre: string) => `Je décroche l'affiche « ${titre} ».`,
  decrocherEnCachette: (titre: string) => `Je décroche l'affiche « ${titre} », sous le manteau.`,
  porteOuverte: "À la porte de la ville, le personnage montre sa plaque de la guilde : on ne lui demande pas de péage.",
  interdite: "La guilde est interdite ici. À qui porte sa plaque, des affiches passent encore sous le manteau, là où l'on boit.",
  sansContact: "Personne ici ne sait rien, ou ne veut rien dire, de ce qui passerait sous le manteau.",
  ligne: (a: { rang: string | null; titre: string; prime: string; reste: number | null }) => `« ${a.titre} »${a.rang === null ? "" : `, rang ${a.rang}`}, ${a.prime}${a.reste === null ? "" : a.reste <= 1 ? ", à finir avant demain" : `, à finir en ${a.reste} jours`}`,
  sansPrime: "payée d'un service",
  sansPlaque: (cout: string) => `Sans plaque, le comptoir n'en confie aucune au personnage. S'inscrire coûte ${cout}.`,
  inscription: (ville: string, rang: string, cout: string) => `Le personnage donne son nom au registre de la guilde à ${ville}, paie ${cout} et reçoit sa plaque, de rang ${rang}.`,
  dejaInscrit: (rang: string) => `Le personnage a déjà sa plaque, de rang ${rang}.`,
  inscriptionTropChere: (cout: string) => `L'inscription à la guilde coûte ${cout}, et le personnage ne les a pas.`,
  sansMaison: "Il n'y a pas de maison de la guilde ici où s'inscrire.",
  caution: (somme: string) => `Le personnage dépose une caution de ${somme}, rendue avec la prime.`,
  cautionManque: (somme: string) => `La quête n'est pas confiée au personnage : il faut déposer une caution de ${somme}, qu'il n'a pas.`,
  cautionRendue: (somme: string) => `la caution de ${somme}`,
  cautionPerdue: (somme: string) => `La caution de ${somme} reste à la guilde.`,
  monte: (rang: string) => `La guilde donne au personnage une plaque de rang ${rang}.`,
  epreuve: (rang: string) => `Le personnage a fait assez pour le rang ${rang} ; il lui reste à en passer l'épreuve.`,
  aLEpreuve: "Après deux échecs, la guilde ne confiera au personnage que des quêtes plus simples, jusqu'à la prochaine réussite.",
  surLaCarte: (a: { prime: string; rang: string | null; caution: string | null; reste: number }) => [a.prime, ...(a.rang === null ? [] : [`rang ${a.rang}`]), ...(a.caution ? [`caution de ${a.caution}`] : []), a.reste <= 1 ? "à finir avant demain" : `à finir en ${a.reste} jours`].join(" · "),
  pli: (nom: string) => `On remet au personnage l'objet à porter : ${premiere(nom)}.`,
} as const;
