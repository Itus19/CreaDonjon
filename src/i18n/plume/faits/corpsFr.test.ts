import { describe, expect, it } from "vitest";
import { phraseParDefaut, ref, type FaitADire } from "@/src/core/plume/fait";
import { CORPS } from "./corpsFr";

const edran = ref("pj", "Edran", { estLePersonnage: true });
const brigand = ref("b", "Le brigand");
const eux = { acteur: brigand, cible: edran };
const jet = { de: 12, reussites: 1, echecs: 2, sur: 3 };
const moyen = (nom: string) => ({ cle: "", nom });

/** Chaque sorte, avec la phrase écrite en dur avant V4-303, au caractère près. */
const DORES: [FaitADire, string][] = [
  [{ sorte: "soif_du_jour", mesures: { jour: 3, sur: 1, epuisement: 1 } }, "Fin du jour 3 : moins de 1 litres d'eau bus, la soif coûte 1 niveau d'Épuisement."],
  [{ sorte: "jeune", mesures: { jour: 6, jours: 5, epuisement: 1 } }, "Fin du jour 6 : 5 jours sans manger, 1 niveau d'Épuisement sans jet."],
  [{ sorte: "faim_du_jour", sauvegarde: "Constitution", mesures: { jour: 2, total: 12, dd: 10 }, issue: "reussite" }, "Fin du jour 2 : trop peu mangé, sauvegarde de Constitution 12 contre DD 10, réussie."],
  [{ sorte: "faim_du_jour", sauvegarde: "Constitution", mesures: { jour: 2, total: 7, dd: 10, epuisement: 1 }, issue: "echec" }, "Fin du jour 2 : trop peu mangé, sauvegarde de Constitution 7 contre DD 10, ratée : 1 niveau d'Épuisement."],
  [{ sorte: "repas_du_soir", moyen: { cle: "ration", nom: "une ration est mangée" } }, "Avant de dormir, une ration est mangée."],
  [{ sorte: "cueillette_mangee", moyen: { cle: "x", nom: "Mûres" }, mesures: { quantite: 1 } }, "Avant de dormir, une portion est mangée : Mûres."],
  [{ sorte: "cueillette_mangee", moyen: { cle: "x", nom: "Mûres" }, mesures: { quantite: 3 } }, "Avant de dormir, 3 portions sont mangées : Mûres."],
  [{ sorte: "chute_lente", acteur: edran, mesures: { metres: 9 } }, "Edran descend lentement de 9 m (chute lente) : aucun dégât, toujours debout."],
  [{ sorte: "chute", acteur: edran, mesures: { metres: 9, degats: 8 }, chiffres: "3d6 = 8", circonstances: ["a_terre"] }, "Edran tombe de 9 m : 3d6 = 8 dégâts contondants, à terre à l'arrivée."],
  [{ sorte: "chute", acteur: edran, mesures: { metres: 9, degats: 0 }, chiffres: "3d6 = 8, 8 amortis par Chute ralentie (Réaction)" }, "Edran tombe de 9 m : 3d6 = 8, 8 amortis par Chute ralentie (Réaction) : 0 dégâts contondants."],
  [{ sorte: "froid_sans_risque", acteur: edran, mesures: { degres: -18 } }, "Froid extrême (-18 °C ou moins) : Edran est protégé·e, aucune sauvegarde."],
  [{ sorte: "froid_menace", acteur: edran, mesures: { degres: -18, dd: 10 } }, "Froid extrême (-18 °C ou moins) : chaque heure exposée, Edran devra réussir une sauvegarde de Constitution DD 10 ou gagner 1 niveau d'Épuisement."],
  [{ sorte: "froid_menace", acteur: edran, mesures: { degres: -18, dd: 10 }, circonstances: ["couverture"] }, "Froid extrême (-18 °C ou moins) : chaque heure exposée, Edran devra réussir une sauvegarde de Constitution DD 10 ou gagner 1 niveau d'Épuisement (la couverture donne l'avantage)."],
  [{ sorte: "chaleur_resistee", acteur: edran, mesures: { degres: 38 } }, "Chaleur extrême (38 °C ou plus) : Edran y résiste, aucune sauvegarde."],
  [{ sorte: "chaleur_avec_eau", acteur: edran, mesures: { degres: 38 } }, "Chaleur extrême (38 °C ou plus) : Edran a de l'eau, rien tant qu'elle dure."],
  [{ sorte: "chaleur_sans_eau", acteur: edran, mesures: { degres: 38, dd: 5, dd_pas: 1 } }, "Chaleur extrême (38 °C ou plus) : sans eau, chaque heure, Edran devra réussir une sauvegarde de Constitution (DD 5, +1 par heure) ou gagner 1 niveau d'Épuisement."],
  [{ sorte: "eau_glacee_tolerance", acteur: edran, mesures: { minutes: 14, dd: 10 } }, "Eau glacée : Edran tient 14 minutes, puis chaque minute demande une sauvegarde de Constitution DD 10."],
  [{ sorte: "eau_profonde", acteur: edran, mesures: { dd: 10 } }, "Eau profonde : chaque heure de nage, Edran devra réussir une sauvegarde de Constitution DD 10 ou gagner 1 niveau d'Épuisement."],
  [{ sorte: "haute_altitude", mesures: { metres: 6000 } }, "Haute altitude (6000 m ou plus) : chaque heure de marche compte double pour la journée de voyage."],
  [{ sorte: "verglas_la", mesures: { dd: 10 } }, "Verglas : terrain difficile ; en combat, entrer dessus ou y commencer son tour demande une sauvegarde de Dextérité DD 10, sinon à terre."],
  [{ sorte: "glace_fine_la" }, "Glace fine : elle peut céder sous le poids."],
  [{ sorte: "vent_fort_la" }, "Vent fort : désavantage aux attaques à distance avec une arme, les flammes nues s'éteignent, qui vole doit se poser à la fin de son tour."],
  [{ sorte: "precipitations_la" }, "Fortes précipitations : visibilité réduite, désavantage aux tests de Sagesse (Perception), les flammes nues s'éteignent sous la pluie."],
  [{ sorte: "sauvegarde_milieu", acteur: edran, moyen: moyen("Une heure de froid extrême"), sauvegarde: "Constitution", issue: "reussite", mesures: { total: 14, dd: 10 }, circonstances: ["avantage"] }, "Une heure de froid extrême : Edran, sauvegarde de Constitution 14 (avantage) contre DD 10, réussie."],
  [{ sorte: "sauvegarde_milieu", acteur: edran, moyen: moyen("Une heure de chaleur extrême sans eau"), sauvegarde: "Constitution", issue: "echec", mesures: { total: 3, dd: 5, epuisement: 1 }, circonstances: ["desavantage"] }, "Une heure de chaleur extrême sans eau : Edran, sauvegarde de Constitution 3 (désavantage) contre DD 5, ratée : 1 niveau d'Épuisement."],
  [{ sorte: "sauvegarde_verglas", acteur: edran, sauvegarde: "Dextérité", issue: "echec", mesures: { total: 7, dd: 10 } }, "Verglas : Edran, sauvegarde de Dextérité 7 contre DD 10, ratée : glisse et tombe à terre."],
  [{ sorte: "sauvegarde_verglas", acteur: edran, sauvegarde: "Dextérité", issue: "reussite", mesures: { total: 12, dd: 10 } }, "Verglas : Edran, sauvegarde de Dextérité 12 contre DD 10, réussie : garde l'équilibre."],
  [{ sorte: "glace_cede", acteur: edran, mesures: { kg: 90, kg_max: 75 } }, "La glace fine cède sous Edran (90 kg contre 75 kg qu'elle portait), et c'est la chute dans l'eau glacée."],
  [{ sorte: "glace_tient", acteur: edran }, "La glace craque mais tient sous Edran."],
  [{ sorte: "flamme_eteinte", acteur: edran, moyen: moyen("la torche") }, "Le vent éteint la torche d'Edran."],
  [{ sorte: "flamme_eteinte", acteur: edran, moyen: moyen("la torche"), circonstances: ["pluie"] }, "La pluie éteint la torche d'Edran."],
  [{ sorte: "jet_mort_releve", mesures: { de: 20, soin: 1 } }, "Jet contre la mort : 20 naturel — se relève avec 1 PV."],
  [{ sorte: "jet_mort_releve", mesures: { de: 19, soin: 1 } }, "Jet contre la mort : 19, qui vaut un 20 (Survivant) — se relève avec 1 PV."],
  [{ sorte: "jet_mort_fatal", mesures: jet }, "Jet contre la mort : 12 — échec (réussites 1/3, échecs 2/3). Mort : la partie est terminée."],
  [{ sorte: "jet_mort_stabilise", mesures: jet }, "Jet contre la mort : 12 — réussite (réussites 1/3, échecs 2/3). Stabilisé·e, hors de danger mais inconscient·e."],
  [{ sorte: "jet_mort", mesures: jet, issue: "reussite" }, "Jet contre la mort : 12 — réussite (réussites 1/3, échecs 2/3)."],
  [{ sorte: "jet_mort", mesures: jet, issue: "fumble" }, "Jet contre la mort : 12 — 1 naturel, deux échecs (réussites 1/3, échecs 2/3)."],
  [{ sorte: "jet_mort", mesures: jet, issue: "echec" }, "Jet contre la mort : 12 — échec (réussites 1/3, échecs 2/3)."],
  [{ sorte: "tour_inconscient" }, "Inconscient·e mais stabilisé·e : rien à faire ce tour."],
  [{ sorte: "reveil_du_stabilise", mesures: { heures: 1, soin: 1 } }, "Stabilisé·e, reprend connaissance au bout de 1 heure (1d4) avec 1 PV."],
  [{ sorte: "reveil_du_stabilise", mesures: { heures: 3, soin: 1 } }, "Stabilisé·e, reprend connaissance au bout de 3 heures (1d4) avec 1 PV."],
  [{ sorte: "capture", ...eux }, "Le brigand ligote Edran (Entravé·e) et panse ses plaies : capturé·e."],
  [{ sorte: "achevement", ...eux }, "Le brigand achève Edran. Mort : la partie est terminée."],
  [{ sorte: "fouille_sans_prise", ...eux }, "Le brigand fouille Edran, sans rien emporter."],
  [{ sorte: "fouille_bredouille", ...eux }, "Le brigand fouille Edran et ne trouve rien à prendre."],
  [{ sorte: "detroussage", ...eux, texte: "sa bourse (3 po)" }, "Le brigand détrousse Edran et emporte sa bourse (3 po)."],
  [{ sorte: "laisse_a_terre", ...eux }, "Le brigand laisse Edran à terre."],
  [{ sorte: "sous_bonne_garde", ...eux }, "Le brigand garde Edran sous bonne garde."],
  [{ sorte: "emmene_captif", ...eux, moyen: moyen("la cellule") }, "Le brigand emmène Edran et l'enferme dans la cellule."],
  [{ sorte: "emmene_captif", ...eux, moyen: moyen("la cellule"), texte: "au poste" }, "Le brigand emmène Edran au poste et l'enferme dans la cellule."],
  [{ sorte: "compagnon_reprend", acteur: ref("c", "Mira") }, "Mira reprend la route."],
  [{ sorte: "compagnon_reprend", acteur: ref("c", "Mira"), cible: edran }, "Mira reprend la route, là où Edran a trouvé la mort."],
  [{ sorte: "heritier_parent", cible: edran, moyen: moyen("son enfant") }, "Le personnage est son enfant d'Edran."],
  [{ sorte: "heritier_simple", cible: edran }, "Le personnage hérite d'Edran."],
  [{ sorte: "air_de_famille", texte: "les yeux de sa mère" }, "Le personnage a les yeux de sa mère."],
  [{ sorte: "biens_recus", cible: edran, mesures: { quantite: 1 } }, "Tout ce qui restait à Edran revient au personnage : 1 objet et sa bourse, et ses dettes avec."],
  [{ sorte: "biens_recus", cible: edran, mesures: { quantite: 4 } }, "Tout ce qui restait à Edran revient au personnage : 4 objets et sa bourse, et ses dettes avec."],
  [{ sorte: "a_bout_de_forces", acteur: edran, mesures: { epuisement: 1 } }, "Edran en sort à bout de forces : Épuisement +1."],
  [{ sorte: "lot_ouvert", acteur: edran, moyen: moyen("Sac de grain"), mesures: { quantite: 10 }, texte: "grain noir" }, "Edran ouvre « Sac de grain » : 10 portions de grain noir."],
  [{ sorte: "plante_etrange_revelee", moyen: moyen("Givrelle"), texte: "ses feuilles sont froides" }, "Cette plante étrange est « Givrelle » : ses feuilles sont froides."],
  [{ sorte: "pied_reconnu", acteur: ref("", "Ysé"), moyen: moyen("Givrelle"), texte: "Herbe étrange" }, "Ysé s'arrête devant « Herbe étrange » : la magie l'a changée, c'est « Givrelle »."],
  [{ sorte: "etude_de_pied_vaine", acteur: edran, moyen: moyen("Herbe étrange") }, "Edran étudie « Herbe étrange » sans comprendre ce que la magie y a fait."],
  [{ sorte: "etude_de_pied", acteur: edran, mesures: { total: 17 } }, "Edran étudie la plante (Arcanes 17)."],
  [{ sorte: "portion_goutee", acteur: edran, moyen: moyen("Baies noires") }, "Edran goûte une portion : Baies noires."],
  [{ sorte: "portion_mangee", acteur: edran, moyen: moyen("Baies noires") }, "Edran mange une portion : Baies noires."],
  [{ sorte: "portion_employee", acteur: edran, moyen: moyen("Ortie") }, "Edran emploie une portion : Ortie."],
  [{ sorte: "portion_dans_l_ouvrage", moyen: moyen("Ortie") }, "Une portion de « Ortie » entre dans l'ouvrage."],
  [{ sorte: "matiere_dans_l_ouvrage", moyen: moyen("Fer d'épine") }, "« Fer d'épine » entre dans l'ouvrage."],
];

describe("ce que le corps endure (V4-303)", () => {
  it.each(DORES)("redonne la phrase d'avant au caractère près (%#)", (f, phrase) => expect(phraseParDefaut(f)).toBe(phrase));
  it("chaque sorte de cette famille a sa phrase dorée", () => expect(new Set(DORES.map(([f]) => f.sorte))).toEqual(new Set(Object.keys(CORPS))));
});
