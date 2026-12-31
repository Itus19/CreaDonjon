import type { AvisDUnMembre, Depart, Partage, RefusDEnEtre } from "@/src/core/rules/compagnie";
import type { IssueDeLaPrise, Maniere } from "@/src/core/rules/compagniesRivales";
import { elider } from "@/src/i18n/tableauFr";

/** V4-354 — Les mots des compagnies : leurs noms, ce qui s'y dit, ce que la guilde en raconte. Épicène. */
const enumerer = (xs: readonly string[]) => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} et ${xs.at(-1)}`);

export const PARTAGE_FR: Readonly<Record<Partage, string>> = {
  equal: "à parts égales",
  leader_double: "deux parts à qui mène, une à chaque membre",
  wages: "des gages fixes, et le reste à qui mène",
  common_chest: "tout à la caisse commune",
};
export const MANIERE_FR: Readonly<Record<Maniere, string>> = {
  prudent: "ne prend pas de risque",
  venal: "va où l'on paie le mieux",
  loyal: "ne laisse personne derrière",
  reckless: "vise toujours plus haut",
  devout: "part après la prière",
};

const REFUS_FR: Readonly<Record<RefusDEnEtre, (nom: string) => string>> = {
  complet: () => "La compagnie est au complet.",
  deja: (nom) => `${nom} en est déjà.`,
  ailleurs: (nom) => `${nom} décline : une autre charge l'attend ici.`,
  rang: (nom) => `${nom} décline : leurs rangs sont trop éloignés pour prendre les mêmes quêtes.`,
  lien: (nom) => `${nom} décline : le personnage ne lui a pas encore donné assez de raisons de lui faire confiance.`,
};

const RETOUR_FR: Readonly<Record<IssueDeLaPrise, (nom: string, titre: string) => string>> = {
  succeeded: (nom, titre) => `La compagnie « ${nom} » est rentrée : « ${titre} », c'est fait.`,
  returned: (nom, titre) => `La compagnie « ${nom} » est rentrée sans avoir mené à bien « ${titre} ».`,
  one_dead: (nom, titre) => `La compagnie « ${nom} » est rentrée de « ${titre} » sans l'avoir menée à bien, et l'un des siens n'est pas revenu.`,
  lost: (nom, titre) => `La compagnie « ${nom} », partie pour « ${titre} », n'est pas rentrée.`,
};

const DEPART_FR: Readonly<Record<Depart["comment"], (nom: string, somme: string | null) => string>> = {
  part: (nom, somme) => `${nom} l'annonce sans détour : c'est ici que leurs chemins se séparent.${somme ? ` La caisse lui rend sa part, ${somme}.` : ""}`,
  trahit: (nom, somme) => `${nom} a trahi la compagnie et disparu avec la caisse${somme ? ` (${somme})` : ""}. La guilde brise sa plaque.`,
};

export const COMPAGNIES_FR = {
  noms: [
    "Les Cent Pas", "La Lanterne haute", "Les Mains franches", "Les Corbeaux gris", "La Dernière Marche", "Les Sept Clous", "La Corde et le Clou", "Les Lames sobres",
    "Le Pain partagé", "Les Bottes percées", "La Belle Entaille", "Les Veilleurs du gué", "La Table ronde de Mirne", "Les Os de verre", "Le Chien borgne", "Les Voix basses",
    "La Pierre tournée", "Les Loups d'août", "La Bonne Mesure", "Les Fers croisés", "Le Seuil", "Les Épines", "La Grande Ourse", "Les Sans-Retour",
  ] as readonly string[],
  fondee: (nom: string, partage: Partage) => `Le personnage fonde une compagnie, « ${nom} ». Les primes s'y partagent ${PARTAGE_FR[partage].startsWith("à ") ? PARTAGE_FR[partage] : `ainsi : ${PARTAGE_FR[partage]}`}.`,
  dejaUne: (nom: string) => `Le personnage est déjà d'une compagnie, « ${nom} ».`,
  sansCompagnie: "Le personnage n'est d'aucune compagnie.",
  nomParDefaut: (qui: string) => `La compagnie de ${qui}`,
  accepte: (nom: string, compagnie: string, par: "lien" | "besoin") => (par === "lien" ? `${nom} accepte : « ${compagnie} » compte une personne de plus.` : `${nom} accepte, pour avoir de quoi vivre : « ${compagnie} » compte une personne de plus.`),
  refuse: (raison: RefusDEnEtre, nom: string) => REFUS_FR[raison](nom),
  nePasMener: (nom: string) => `Ce n'est pas au personnage d'en décider : ${nom} mène la compagnie.`,
  personneIci: "La personne que le personnage voudrait avoir dans sa compagnie n'est pas là.",
  annonce: (ville: string) => `Le personnage cloue son annonce à la maison de la guilde ${elider(ville)} : qui veut rejoindre sa compagnie s'y présentera dès demain.`,
  annonceDejaLa: "L'annonce du personnage est déjà clouée ici.",
  sansMaison: "Il n'y a pas ici de maison de la guilde où l'on tienne un registre.",
  candidats: (gens: readonly { nom: string; rang: string }[]) => `À la maison de la guilde, l'annonce a fait venir du monde : ${enumerer(gens.map((g) => `${g.nom}, de rang ${g.rang}`))}. Il reste à leur proposer d'en être.`,
  dIci: (cs: readonly { nom: string; meneur: string; rang: string; maniere: Maniere; recrute: boolean }[]) =>
    `Les compagnies de la maison : ${cs.map((c) => `« ${c.nom} », de rang ${c.rang}, que mène ${c.meneur}, et qui ${MANIERE_FR[c.maniere]}${c.recrute ? " (il y reste une place)" : ""}`).join(" ; ")}.`,
  aucuneIci: "Aucune compagnie n'est à la maison de la guilde en ce moment.",
  rejoint: (nom: string, meneur: string) => `${meneur}, qui mène « ${nom} », accepte le personnage dans sa compagnie. C'est ${meneur} qui choisit les quêtes.`,
  refusDePostuler: (meneur: string, raison: "complet" | "rang" | "valeurs") => ({ complet: `${meneur} n'a pas de place à offrir.`, rang: `${meneur} refuse : le personnage n'a pas encore le rang qu'il faut.`, valeurs: `${meneur} refuse : leurs façons de voir le métier ne s'accordent pas.` })[raison],
  quitte: (nom: string, somme: string | null) => `Le personnage quitte « ${nom} ».${somme ? ` Sa part de la caisse lui revient, ${somme}.` : ""}`,
  dissoute: (nom: string) => `« ${nom} » se sépare : chaque membre reprend sa route avec sa part de la caisse.`,
  renvoie: (nom: string, somme: string | null) => `Le personnage se sépare de ${nom}${somme ? `, qui reçoit sa part de la caisse, ${somme}` : ""}.`,
  reste: (nom: string) => `${nom} reste à la ville et attendra le retour de la compagnie.`,
  revient: (nom: string, aLaSuite: boolean) => (aLaSuite ? `${nom} reprend la route avec la compagnie, à la suite : trois personnes marchent déjà aux côtés du personnage.` : `${nom} reprend la route aux côtés du personnage.`),
  partage: (p: Partage) => `La compagnie en convient : les primes se partagent ${PARTAGE_FR[p].startsWith("à ") ? PARTAGE_FR[p] : `ainsi : ${PARTAGE_FR[p]}`}.`,
  versee: (somme: string, caisse: string) => `Le personnage met ${somme} dans la caisse de la compagnie : elle contient ${caisse}.`,
  reprise: (somme: string, caisse: string) => `Le personnage tire ${somme} de la caisse de la compagnie : il y reste ${caisse}.`,
  caisseCourte: (caisse: string) => `La caisse de la compagnie ne contient que ${caisse}.`,
  bourseCourte: "Le personnage n'a pas cette somme sur lui.",
  parts: (p: { siens: readonly { nom: string; somme: string }[]; personnage: string | null; caisse: string | null }) =>
    `La prime se partage : ${enumerer([...(p.personnage ? [`${p.personnage} au personnage`] : []), ...p.siens.map((x) => `${x.somme} à ${x.nom}`), ...(p.caisse ? [`${p.caisse} à la caisse`] : [])])}.`,
  avis: (a: AvisDUnMembre) => (a.avis === "refuse" ? `${a.nom} juge cette quête indigne et reste à la ville.` : `${a.nom} juge cette quête indigne, le dit, et vient quand même.`),
  gagesRefusent: (nom: string, prime: string) => `${nom} n'est là que pour ses gages, et n'ira pas à une quête de ce rang sans une prime de ${prime} : ses services s'arrêtent ici.`,
  gagesPrime: (nom: string, prime: string) => `${nom} reçoit une prime de ${prime} pour le danger, et vient.`,
  depart: (d: Depart, somme: string | null) => DEPART_FR[d.comment](d.nom, somme),
  cotisation: (somme: string, dOu: "caisse" | "bourse") => `La cotisation de la guilde est réglée pour la compagnie : ${somme}, ${dOu === "caisse" ? "de la caisse" : "de la bourse du personnage"}.`,
  cotisationImpayee: (somme: string) => `La guilde réclame la cotisation de la compagnie, ${somme}, et personne n'a de quoi la régler.`,
  mort: (nom: string, heritier: string | null, somme: string | null) => `La compagnie a perdu ${nom}. Sa plaque ira au comptoir${somme ? `, et sa part, ${somme}, ${heritier ? `à ${heritier}` : "au coffre de la guilde"}` : ""}.`,
  propose: (meneur: string, titre: string) => `${meneur} mène la compagnie et choisit : « ${titre} ».`,
  retour: (issue: IssueDeLaPrise, nom: string, titre: string) => RETOUR_FR[issue](nom, titre),
  retrouvee: (qui: string, nom: string) => `Le personnage retrouve ${qui}, qui menait « ${nom} » : à bout de forces, mais en vie.`,
  parties: (xs: readonly { nom: string; titre: string }[]) => `D'autres compagnies sont déjà en chemin : ${xs.map((x) => `« ${x.nom} » pour « ${x.titre} »`).join(" ; ")}.`,
  observe: (nom: string) => `Pour l'épreuve du rang, la guilde envoie quelqu'un observer la quête : ${nom}, qui ne s'en mêlera pas.`,
} as const;
