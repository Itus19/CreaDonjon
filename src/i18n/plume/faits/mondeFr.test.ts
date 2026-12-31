import { describe, expect, it } from "vitest";
import { phraseParDefaut, ref, type FaitADire } from "@/src/core/plume/fait";
import { MONDE } from "./mondeFr";

const edran = ref("pj", "Edran", { estLePersonnage: true });
const yse = ref("y", "Ysé");
const moyen = (nom: string) => ({ cle: "", nom });
const quete = moyen("Le puits");
const approche = { total: 12, dd: 14 };

/** Chaque sorte, avec la phrase écrite en dur avant V4-303, au caractère près. */
const DORES: [FaitADire, string][] = [
  [{ sorte: "effet_dissipe", moyen: moyen("Dissipation de la magie"), cible: edran, texte: "Bénédiction, Hâte (test d'incantation : 15 contre DD 13)" }, "Dissipation de la magie : Bénédiction, Hâte (test d'incantation : 15 contre DD 13) prend fin sur Edran."],
  [{ sorte: "etat_leve", moyen: moyen("Restauration"), cible: edran, texte: "Charmé, Pétrifié" }, "Restauration : Edran n'est plus Charmé, Pétrifié."],
  [{ sorte: "effet_resiste", moyen: moyen("Hâte"), mesures: { total: 9, dd: 13 } }, "Hâte résiste (test d'incantation : 9 contre DD 13)."],
  [{ sorte: "rien_a_lever", moyen: moyen("Restauration"), cible: edran }, "Restauration : rien à lever sur Edran."],
  [{ sorte: "sosie_devoile", moyen: moyen("Belladone"), texte: "Myrtille" }, "Ce n'était pas « Myrtille » mais « Belladone »."],
  [{ sorte: "sosie_devoile", moyen: moyen("Belladone"), texte: "Myrtille", circonstances: ["en_preparant"] }, "En préparant les plantes : Ce n'était pas « Myrtille » mais « Belladone »."],
  [{ sorte: "plante_nommee", moyen: moyen("Belladone") }, "La plante inconnue est « Belladone »."],
  [{ sorte: "plante_nommee", moyen: moyen("Belladone"), circonstances: ["en_preparant"] }, "En préparant les plantes : La plante inconnue est « Belladone »."],
  [{ sorte: "personne_ne_connait_les_plantes" }, "Personne ici ne s'y connaît en plantes."],
  [{ sorte: "recolte_deja_nommee", acteur: yse, cible: edran }, "Ysé regarde la récolte d'Edran : chaque plante porte déjà son vrai nom."],
  [{ sorte: "plante_reconnue", acteur: yse, cible: edran, moyen: moyen("Belladone") }, "Ysé reconnaît « Belladone »."],
  [{ sorte: "plante_reconnue", acteur: yse, cible: edran, moyen: moyen("Belladone"), texte: "Myrtille" }, "Ysé reconnaît « Belladone », qu'Edran prenait pour « Myrtille »."],
  [{ sorte: "pas_de_plante_inconnue", acteur: edran }, "Edran n'a pas de plante inconnue dans son sac."],
  [{ sorte: "etude_de_plante_vaine", acteur: edran, moyen: moyen("baies noires") }, "Edran étudie la plante (baies noires) sans parvenir à la nommer aujourd'hui."],
  [{ sorte: "plante_identifiee", acteur: edran, moyen: moyen("Belladone") }, "Edran étudie la plante : c'est « Belladone »."],
  [{ sorte: "rien_a_cueillir_ici" }, "Ici, il n'y a rien à cueillir ni à pêcher : il faut d'abord sortir dans la nature."],
  [{ sorte: "mange_sur_place", mesures: { quantite: 1 } }, "Une portion est mangée sur place."],
  [{ sorte: "mange_sur_place", mesures: { quantite: 3 } }, "3 portions sont mangées sur place."],
  [{ sorte: "pas_de_gibier_ici" }, "Ici, il n'y a pas de gibier à traquer : il faut d'abord sortir dans la nature."],
  [{ sorte: "bete_deja_filee" }, "Au bout de la piste, la bête a déjà filé."],
  [{ sorte: "approche_fuite", mesures: approche }, "L'approche est manquée (Discrétion 12 contre une Perception passive de 14) : la bête lève la tête et détale."],
  [{ sorte: "approche_reussie", mesures: approche }, "L'approche réussit (Discrétion 12 contre une Perception passive de 14)."],
  [{ sorte: "approche_face", mesures: approche }, "L'approche est manquée (Discrétion 12 contre une Perception passive de 14) : la bête fait face."],
  [{ sorte: "vivres_gates", texte: "Viande de cerf, Truite" }, "Trop vieux pour se manger, jeté : Viande de cerf, Truite."],
  [{ sorte: "trafic_vu_sans_suite" }, "Quelqu'un a vu l'échange, mais ici la garde ferme les yeux."],
  [{ sorte: "trafic_vu_denonce" }, "Quelqu'un a vu l'échange, et la garde est prévenue."],
  [{ sorte: "contrebande_saisie", texte: "Sel, Soie" }, "La garde saisit la marchandise interdite : Sel, Soie."],
  [{ sorte: "loi_expliquee", texte: "Le vol coûte une amende." }, "On explique au personnage la loi d'ici. Le vol coûte une amende."],
  [{ sorte: "intime", texte: "Mira accueille l'avance d'Aube (le baiser)." }, "Mira accueille l'avance d'Aube (le baiser)."],
  [{ sorte: "intime_jalousie", texte: "Bran a tout vu." }, "Bran a tout vu."],
  [{ sorte: "vie_de_maison", texte: "La maison de Mira réclame 3 po." }, "La maison de Mira réclame 3 po."],
  [{ sorte: "edits_expliques", texte: "Le sel est taxé." }, "On lui dit aussi ce que l'État règle du commerce. Le sel est taxé."],
  [{ sorte: "entendu", acteur: yse, texte: "On a crié au marché." }, "Le personnage surprend ces mots, qu'Ysé dit à d'autres : « On a crié au marché. »"],
  [{ sorte: "quete_offerte", acteur: yse, moyen: quete, texte: "Aller voir ; Revenir" }, "Ysé confie une tâche au personnage, « Le puits » : Aller voir ; Revenir. La carte de la quête attend la réponse : le personnage n'a encore rien accepté, et aucune somme n'est dite."],
  [{ sorte: "guilde", texte: "Le personnage reçoit sa plaque." }, "Le personnage reçoit sa plaque."],
  [{ sorte: "annonce_lue", moyen: quete, texte: "Aller voir ; Revenir" }, "Le personnage lit une annonce, « Le puits » : Aller voir ; Revenir. La carte de la quête attend la réponse : rien n'est encore accepté."],
  [{ sorte: "refus_de_confier", acteur: yse }, "Ysé ne veut rien confier au personnage."],
  [{ sorte: "rien_a_confier", acteur: yse }, "Ysé n'a pas de tâche à confier au personnage aujourd'hui."],
  [{ sorte: "tache_a_finir", acteur: yse, moyen: quete }, "Ysé rappelle au personnage la tâche déjà acceptée, « Le puits » : elle est à finir d'abord."],
  [{ sorte: "quete_en_attente", moyen: quete }, "La quête « Le puits » attend toujours une réponse du personnage."],
  [{ sorte: "pas_de_panneau" }, "Il n'y a pas de panneau d'annonces ici."],
  [{ sorte: "panneau_sans_nouveaute" }, "Aucune annonce nouvelle au panneau aujourd'hui."],
  [{ sorte: "quete_acceptee", moyen: quete }, "Le personnage accepte la quête « Le puits »."],
  [{ sorte: "quete_refusee", moyen: quete }, "Le personnage refuse la quête « Le puits »."],
  [{ sorte: "quete_abandonnee", moyen: quete }, "Le personnage abandonne la quête « Le puits »."],
  [{ sorte: "etape_accomplie", moyen: quete, texte: "Aller voir" }, "Étape accomplie de la quête « Le puits » : Aller voir."],
  [{ sorte: "quete_reussie", moyen: quete }, "La quête « Le puits » est réussie."],
  [{ sorte: "quete_reussie", moyen: quete, texte: "100 XP, 5 po" }, "La quête « Le puits » est réussie. Récompense : 100 XP, 5 po."],
  [{ sorte: "quete_perdue_donneur_mort", moyen: quete }, "La quête « Le puits » échoue : la personne qui l'avait confiée est morte."],
  [{ sorte: "quete_perdue_delai", moyen: quete }, "La quête « Le puits » échoue : le délai est passé."],
  [{ sorte: "negociation_accord", acteur: yse, moyen: quete, mesures: { po: 50 } }, "Ysé accepte de payer 50 po pour la quête « Le puits »."],
  [{ sorte: "negociation_vexe", acteur: yse, moyen: quete }, "Ysé se vexe de la demande et ne promet plus rien pour la quête « Le puits »."],
  [{ sorte: "negociation_maintenue", acteur: yse, moyen: quete, mesures: { po: 30 } }, "Ysé ne cède rien : la récompense de la quête « Le puits » reste de 30 po."],
  [{ sorte: "negociation_sans_somme", acteur: yse, moyen: quete }, "Ysé ne promet aucune somme pour la quête « Le puits »."],
  [{ sorte: "fil_rumeur", texte: "Le pont a cédé." }, "On en parle autour du personnage, qui l'entend sans l'avoir vu : « Le pont a cédé. »"],
  [{ sorte: "fil_rumeur", texte: "À Valmont, le pont a cédé.", circonstances: ["ailleurs"] }, "À Valmont, le pont a cédé."],
  [{ sorte: "fil_evenement", texte: "Le pont a cédé." }, "Le pont a cédé."],
  [{ sorte: "fil_detail", texte: "des volets clos." }, "En ville, cela se remarque encore : des volets clos."],
  [{ sorte: "embuscade_vue_venir" }, "Vous l'avez vu venir : il n'a pas l'avantage de la surprise."],
  [{ sorte: "embuscade_subie" }, "Vous ne l'avez pas vu venir."],
  [{ sorte: "attaque_de_face" }, "Le personnage attaque."],
  [{ sorte: "paiement_en_face", mesures: { pc: 1250 }, texte: "12 po 5 pa" }, "Le personnage paie 12 po 5 pa."],
  [{ sorte: "mensonge_en_face", issue: "reussite", mesures: { total: 15, dd: 12 } }, "Tromperie 15 contre DD 12, réussi."],
  [{ sorte: "mensonge_en_face", issue: "echec", mesures: { total: 8, dd: 12 } }, "Tromperie 8 contre DD 12, raté."],
  [{ sorte: "venue_a_l_appel", acteur: yse }, "À l'appel du personnage, Ysé entre dans la scène."],
  [{ sorte: "silhouette_a_l_appel", acteur: ref("s", "Une rousse"), texte: "au regard vif" }, "À l'appel du personnage, une personne entre dans la scène : Une rousse (au regard vif)."],
  [{ sorte: "geste_d_un_present", acteur: yse, texte: "essuie une chope" }, "Ysé essuie une chope."],
  [{ sorte: "geste_d_un_present", acteur: yse, texte: "essuie une chope", moyen: { cle: "air", nom: "méfiant" } }, "Ysé essuie une chope, l'air méfiant."],
  [{ sorte: "facon_de_parler", acteur: yse, texte: "voix basse" }, "Sa façon de parler : voix basse."],
  [{ sorte: "appel_sans_reponse" }, "Personne ne répond à l'appel du personnage : personne de nouveau n'entre dans la scène."],
];

describe("ce que le monde offre et répond (V4-303)", () => {
  it.each(DORES)("redonne la phrase d'avant au caractère près (%#)", (f, phrase) => expect(phraseParDefaut(f)).toBe(phrase));
  it("chaque sorte de cette famille a sa phrase dorée", () => expect(new Set(DORES.map(([f]) => f.sorte))).toEqual(new Set(Object.keys(MONDE))));
});
