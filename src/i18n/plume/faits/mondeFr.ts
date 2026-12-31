import { FIL_MONTRE_FR } from "@/src/i18n/filsFr";
import { FAITS_DE_QUETE_FR } from "@/src/i18n/quetesFr";
import { accoler } from "@/src/core/plume/accord";
import { contre, de, nom, puis, quoi, qui, reussi, type F, type Phrases } from "./morceaux";

/** « En préparant les plantes : … », quand c'est à l'atelier qu'on le voit. */
const enPreparant = (f: F) => (f.circonstances?.includes("en_preparant") ? "En préparant les plantes : " : "");
/** « Discrétion 12 contre une Perception passive de 14 ». */
const approche = (f: F) => `Discrétion ${f.mesures?.total} contre une Perception passive de ${f.mesures?.dd}`;
const texte = (f: F) => f.texte ?? "";

/** Ce que le monde offre et répond : cueillette, traque, quêtes, justice, magie d'un lieu, gestes des présents. */
export const MONDE = {
  // --- la magie qu'on défait ---
  effet_dissipe: (f) => `${quoi(f)} : ${texte(f)} prend fin sur ${nom(f.cible)}.`,
  etat_leve: (f) => `${quoi(f)} : ${nom(f.cible)} n'est plus ${texte(f)}.`,
  effet_resiste: (f) => `${quoi(f)} résiste (test d'incantation : ${contre(f)}).`,
  rien_a_lever: (f) => `${quoi(f)} : rien à lever sur ${nom(f.cible)}.`,

  // --- les plantes ---
  sosie_devoile: (f) => `${enPreparant(f)}Ce n'était pas « ${texte(f)} » mais « ${quoi(f)} ».`,
  plante_nommee: (f) => `${enPreparant(f)}La plante inconnue est « ${quoi(f)} ».`,
  personne_ne_connait_les_plantes: () => "Personne ici ne s'y connaît en plantes.",
  recolte_deja_nommee: (f) => `${qui(f)} regarde la récolte ${de(f.cible)} : chaque plante porte déjà son vrai nom.`,
  // `texte` : le nom sous lequel le personnage la prenait, s'il se trompait.
  plante_reconnue: (f) => `${qui(f)} reconnaît « ${quoi(f)} »${f.texte ? `${accoler(", que ", nom(f.cible))} prenait pour « ${f.texte} »` : ""}.`,
  pas_de_plante_inconnue: (f) => `${qui(f)} n'a pas de plante inconnue dans son sac.`,
  etude_de_plante_vaine: (f) => `${qui(f)} étudie la plante (${quoi(f)}) sans parvenir à la nommer aujourd'hui.`,
  plante_identifiee: (f) => `${qui(f)} étudie la plante : c'est « ${quoi(f)} ».`,

  // --- cueillette et traque ---
  rien_a_cueillir_ici: () => "Ici, il n'y a rien à cueillir ni à pêcher : il faut d'abord sortir dans la nature.",
  mange_sur_place: (f) => ((f.mesures?.quantite ?? 1) > 1 ? `${f.mesures?.quantite} portions sont mangées sur place.` : "Une portion est mangée sur place."),
  pas_de_gibier_ici: () => "Ici, il n'y a pas de gibier à traquer : il faut d'abord sortir dans la nature.",
  bete_deja_filee: () => "Au bout de la piste, la bête a déjà filé.",
  approche_fuite: (f) => `L'approche est manquée (${approche(f)}) : la bête lève la tête et détale.`,
  approche_reussie: (f) => `L'approche réussit (${approche(f)}).`,
  approche_face: (f) => `L'approche est manquée (${approche(f)}) : la bête fait face.`,
  vivres_gates: (f) => `Trop vieux pour se manger, jeté : ${texte(f)}.`,

  // --- la justice ---
  trafic_vu_sans_suite: () => "Quelqu'un a vu l'échange, mais ici la garde ferme les yeux.",
  trafic_vu_denonce: () => "Quelqu'un a vu l'échange, et la garde est prévenue.",
  contrebande_saisie: (f) => `La garde saisit la marchandise interdite : ${texte(f)}.`,
  loi_expliquee: (f) => `On explique au personnage la loi d'ici. ${texte(f)}`,
  edits_expliques: (f) => `On lui dit aussi ce que l'État règle du commerce. ${texte(f)}`,

  // --- la parenté (V4-331) ---
  vie_de_maison: (f) => texte(f),

  // --- l'intime (V4-388) : `moyen.cle` le geste ou l'étape, `seuil` le motif de la réponse ---
  intime: (f) => texte(f),
  intime_jalousie: (f) => texte(f),

  // --- la vie du lieu ---
  entendu: (f) => `Le personnage surprend ces mots${accoler(", que ", qui(f))} dit à d'autres : « ${texte(f)} »`,

  // --- les quêtes ---
  quete_offerte: (f) => FAITS_DE_QUETE_FR.offre(qui(f), quoi(f), [texte(f)]),
  annonce_lue: (f) => FAITS_DE_QUETE_FR.annonce(quoi(f), [texte(f)]),
  refus_de_confier: (f) => FAITS_DE_QUETE_FR.refuseDeConfier(qui(f)),
  rien_a_confier: (f) => FAITS_DE_QUETE_FR.rienAConfier(qui(f)),
  tache_a_finir: (f) => FAITS_DE_QUETE_FR.resteAFinir(qui(f), quoi(f)),
  quete_en_attente: (f) => FAITS_DE_QUETE_FR.dejaProposee(quoi(f)),
  pas_de_panneau: () => FAITS_DE_QUETE_FR.pasDePanneau,
  panneau_sans_nouveaute: () => FAITS_DE_QUETE_FR.rienDeNeuf,
  quete_acceptee: (f) => `Le personnage accepte la quête « ${quoi(f)} ».`,
  quete_refusee: (f) => `Le personnage refuse la quête « ${quoi(f)} ».`,
  quete_abandonnee: (f) => `Le personnage abandonne la quête « ${quoi(f)} ».`,
  etape_accomplie: (f) => `Étape accomplie de la quête « ${quoi(f)} » : ${texte(f)}.`,
  quete_reussie: (f) => `La quête « ${quoi(f)} » est réussie.${f.texte ? ` Récompense${puis(f.texte)}.` : ""}`,
  quete_perdue_donneur_mort: (f) => `La quête « ${quoi(f)} » échoue : la personne qui l'avait confiée est morte.`,
  quete_perdue_delai: (f) => `La quête « ${quoi(f)} » échoue : le délai est passé.`,
  negociation_accord: (f) => `${qui(f)} accepte de payer ${f.mesures?.po} po pour la quête « ${quoi(f)} ».`,
  negociation_vexe: (f) => `${qui(f)} se vexe de la demande et ne promet plus rien pour la quête « ${quoi(f)} ».`,
  negociation_maintenue: (f) => `${qui(f)} ne cède rien : la récompense de la quête « ${quoi(f)} » reste de ${f.mesures?.po} po.`,
  negociation_sans_somme: (f) => `${qui(f)} ne promet aucune somme pour la quête « ${quoi(f)} ».`,

  // --- la guilde d'aventure (V4-353) ---
  guilde: (f) => texte(f),

  // --- ce qu'une histoire du monde fait savoir ---
  fil_rumeur: (f) => FIL_MONTRE_FR.rumeur(texte(f), f.circonstances?.includes("ailleurs") === true),
  fil_evenement: (f) => FIL_MONTRE_FR.evenement(texte(f), false),
  fil_detail: (f) => FIL_MONTRE_FR.detail(texte(f), false),

  // --- la confrontation ---
  embuscade_vue_venir: () => "Vous l'avez vu venir : il n'a pas l'avantage de la surprise.",
  embuscade_subie: () => "Vous ne l'avez pas vu venir.",
  attaque_de_face: () => "Le personnage attaque.",
  // `texte` : la somme déjà mise en monnaie, `mesures.pc` la garde en chiffres.
  paiement_en_face: (f) => `Le personnage paie ${texte(f)}.`,
  mensonge_en_face: (f) => `Tromperie ${contre(f)}, ${reussi(f.issue) ? "réussi" : "raté"}.`,

  // --- les présents ---
  // `moyen` : l'air qu'on lui voit, quand il vaut d'être dit.
  geste_d_un_present: (f) => `${qui(f)} ${texte(f)}${f.moyen ? `, l'air ${quoi(f)}` : ""}.`,
  facon_de_parler: (f) => `Sa façon de parler : ${texte(f)}.`,
  venue_a_l_appel: (f) => `À l'appel du personnage, ${qui(f)} entre dans la scène.`,
  silhouette_a_l_appel: (f) => `À l'appel du personnage, une personne entre dans la scène : ${qui(f)} (${texte(f)}).`,
  // Dit aussi à la conteuse : personne de nouveau ne doit entrer.
  appel_sans_reponse: () => "Personne ne répond à l'appel du personnage : personne de nouveau n'entre dans la scène.",
} satisfies Phrases;
