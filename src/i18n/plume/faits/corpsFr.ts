import { a, accorde, capitale, de, contre, nom, quoi, qui, reussi, s, type F, type Phrases } from "./morceaux";

const froid = (f: F) => `Froid extrême (${f.mesures?.degres} °C ou moins)`;
const chaleur = (f: F) => `Chaleur extrême (${f.mesures?.degres} °C ou plus)`;
/** « réussites 1/3, échecs 2/3 » : le compte des jets contre la mort. */
const compte = (f: F) => `réussites ${f.mesures?.reussites}/${f.mesures?.sur}, échecs ${f.mesures?.echecs}/${f.mesures?.sur}`;
const avec = (f: F) => (f.circonstances?.includes("avantage") ? " (avantage)" : f.circonstances?.includes("desavantage") ? " (désavantage)" : "");

/** Ce que le corps endure et ce qui le rétablit : faim, soif, chutes, milieu, repos, blessures. */
export const CORPS = {
  soif_du_jour: (f) => `Fin du jour ${f.mesures?.jour} : moins de ${f.mesures?.sur} litres d'eau bus, la soif coûte ${f.mesures?.epuisement} niveau d'Épuisement.`,
  jeune: (f) => `Fin du jour ${f.mesures?.jour} : ${f.mesures?.jours} jours sans manger, ${f.mesures?.epuisement} niveau d'Épuisement sans jet.`,
  faim_du_jour: (f) => `Fin du jour ${f.mesures?.jour} : trop peu mangé, sauvegarde de ${f.sauvegarde} ${contre(f)}, ${reussi(f.issue) ? "réussie" : `ratée : ${f.mesures?.epuisement} niveau d'Épuisement`}.`,
  repas_du_soir: (f) => `Avant de dormir, ${quoi(f)}.`,
  cueillette_mangee: (f) => `Avant de dormir, ${(f.mesures?.quantite ?? 1) > 1 ? `${f.mesures?.quantite} portions sont mangées` : "une portion est mangée"} : ${quoi(f)}.`,
  chute_lente: (f) => `${qui(f)} descend lentement de ${f.mesures?.metres} m (chute lente) : aucun dégât, toujours debout.`,
  // Amortie, elle annonce son total après le calcul ; sinon, il est dans le calcul.
  chute: (f) => {
    const { metres, degats } = f.mesures ?? {};
    const amortie = f.chiffres?.includes(", ");
    return `${qui(f)} tombe de ${metres} m : ${f.chiffres}${amortie ? ` : ${degats}` : ""} dégâts contondants${f.circonstances?.includes("a_terre") ? ", à terre à l'arrivée" : ""}.`;
  },

  // --- le milieu ---
  froid_sans_risque: (f) => `${froid(f)} : ${qui(f)} est ${accorde(f.acteur, "protégé")}, aucune sauvegarde.`,
  froid_menace: (f) =>
    `${froid(f)} : chaque heure exposée, ${qui(f)} devra réussir une sauvegarde de Constitution DD ${f.mesures?.dd} ou gagner 1 niveau d'Épuisement${f.circonstances?.includes("couverture") ? " (la couverture donne l'avantage)" : ""}.`,
  chaleur_resistee: (f) => `${chaleur(f)} : ${qui(f)} y résiste, aucune sauvegarde.`,
  chaleur_avec_eau: (f) => `${chaleur(f)} : ${qui(f)} a de l'eau, rien tant qu'elle dure.`,
  chaleur_sans_eau: (f) =>
    `${chaleur(f)} : sans eau, chaque heure, ${qui(f)} devra réussir une sauvegarde de Constitution (DD ${f.mesures?.dd}, +${f.mesures?.dd_pas} par heure) ou gagner 1 niveau d'Épuisement.`,
  eau_glacee_tolerance: (f) => `Eau glacée : ${qui(f)} tient ${f.mesures?.minutes} minutes, puis chaque minute demande une sauvegarde de Constitution DD ${f.mesures?.dd}.`,
  eau_profonde: (f) => `Eau profonde : chaque heure de nage, ${qui(f)} devra réussir une sauvegarde de Constitution DD ${f.mesures?.dd} ou gagner 1 niveau d'Épuisement.`,
  haute_altitude: (f) => `Haute altitude (${f.mesures?.metres} m ou plus) : chaque heure de marche compte double pour la journée de voyage.`,
  verglas_la: (f) => `Verglas : terrain difficile ; en combat, entrer dessus ou y commencer son tour demande une sauvegarde de Dextérité DD ${f.mesures?.dd}, sinon à terre.`,
  glace_fine_la: () => "Glace fine : elle peut céder sous le poids.",
  vent_fort_la: () => "Vent fort : désavantage aux attaques à distance avec une arme, les flammes nues s'éteignent, qui vole doit se poser à la fin de son tour.",
  precipitations_la: () => "Fortes précipitations : visibilité réduite, désavantage aux tests de Sagesse (Perception), les flammes nues s'éteignent sous la pluie.",
  sauvegarde_milieu: (f) =>
    `${quoi(f)} : ${qui(f)}, sauvegarde de ${f.sauvegarde} ${f.mesures?.total}${avec(f)} contre DD ${f.mesures?.dd}, ${reussi(f.issue) ? "réussie" : `ratée : ${f.mesures?.epuisement} niveau d'Épuisement`}.`,
  sauvegarde_verglas: (f) => `Verglas : ${qui(f)}, sauvegarde de ${f.sauvegarde} ${contre(f)}, ${reussi(f.issue) ? "réussie : garde l'équilibre" : "ratée : glisse et tombe à terre"}.`,
  glace_cede: (f) => `La glace fine cède sous ${qui(f)} (${f.mesures?.kg} kg contre ${f.mesures?.kg_max} kg qu'elle portait), et c'est la chute dans l'eau glacée.`,
  glace_tient: (f) => `La glace craque mais tient sous ${qui(f)}.`,
  flamme_eteinte: (f) => `${f.circonstances?.includes("pluie") ? "La pluie" : "Le vent"} éteint ${quoi(f)} ${de(f.acteur)}.`,

  // --- à terre ---
  // Un 20 qui n'est pas lu sur le dé : Survivant.
  jet_mort_releve: (f) => `Jet contre la mort : ${(f.mesures?.de ?? 0) >= 20 ? "20 naturel" : `${f.mesures?.de}, qui vaut un 20 (Survivant)`} — se relève avec ${f.mesures?.soin} PV.`,
  jet_mort_fatal: (f) => `Jet contre la mort : ${f.mesures?.de} — échec (${compte(f)}). Mort : la partie est terminée.`,
  jet_mort_stabilise: (f) => `Jet contre la mort : ${f.mesures?.de} — réussite (${compte(f)}). ${capitale(accorde(f.acteur, "stabilisé"))}, hors de danger mais ${accorde(f.acteur, "inconscient")}.`,
  jet_mort: (f) => `Jet contre la mort : ${f.mesures?.de} — ${f.issue === "reussite" ? "réussite" : f.issue === "fumble" ? "1 naturel, deux échecs" : "échec"} (${compte(f)}).`,
  tour_inconscient: (f) => `${capitale(accorde(f.acteur, "inconscient"))} mais ${accorde(f.acteur, "stabilisé")} : rien à faire ce tour.`,
  reveil_du_stabilise: (f) => `${capitale(accorde(f.acteur, "stabilisé"))}, reprend connaissance au bout de ${f.mesures?.heures} heure${s(f.mesures?.heures)} (1d4) avec ${f.mesures?.soin} PV.`,
  capture: (f) => `${qui(f)} ligote ${nom(f.cible)} (${capitale(accorde(f.cible, "entravé"))}) et panse ses plaies : ${accorde(f.cible, "capturé")}.`,
  achevement: (f) => `${qui(f)} achève ${nom(f.cible)}. Mort : la partie est terminée.`,
  fouille_sans_prise: (f) => `${qui(f)} fouille ${nom(f.cible)}, sans rien emporter.`,
  fouille_bredouille: (f) => `${qui(f)} fouille ${nom(f.cible)} et ne trouve rien à prendre.`,
  detroussage: (f) => `${qui(f)} détrousse ${nom(f.cible)} et emporte ${f.texte ?? ""}.`,
  laisse_a_terre: (f) => `${qui(f)} laisse ${nom(f.cible)} à terre.`,
  sous_bonne_garde: (f) => `${qui(f)} garde ${nom(f.cible)} sous bonne garde.`,
  // `texte` : « au poste », quand le personnage change de lieu.
  emmene_captif: (f) => `${qui(f)} emmène ${nom(f.cible)}${f.texte ? ` ${f.texte}` : ""} et l'enferme dans ${quoi(f)}.`,

  // --- après la mort ---
  compagnon_reprend: (f) => (f.cible ? `${qui(f)} reprend la route, là où ${f.cible.nom} a trouvé la mort.` : `${qui(f)} reprend la route.`),
  heritier_parent: (f) => `Le personnage est ${quoi(f)} ${de(f.cible)}.`,
  heritier_simple: (f) => `Le personnage hérite ${de(f.cible)}.`,
  air_de_famille: (f) => `Le personnage a ${f.texte ?? ""}.`,
  biens_recus: (f) => `Tout ce qui restait ${a(f.cible)} revient au personnage : ${f.mesures?.quantite} objet${s(f.mesures?.quantite)} et sa bourse, et ses dettes avec.`,

  // --- ce qu'une plante altérée fait au corps et au sac ---
  a_bout_de_forces: (f) => `${qui(f)} en sort à bout de forces : Épuisement +${f.mesures?.epuisement}.`,
  lot_ouvert: (f) => `${qui(f)} ouvre « ${quoi(f)} » : ${f.mesures?.quantite} portions de ${f.texte ?? ""}.`,
  plante_etrange_revelee: (f) => `Cette plante étrange est « ${quoi(f)} » : ${f.texte ?? ""}.`,
  pied_reconnu: (f) => `${qui(f)} s'arrête devant « ${f.texte ?? ""} » : la magie l'a changée, c'est « ${quoi(f)} ».`,
  etude_de_pied_vaine: (f) => `${qui(f)} étudie « ${quoi(f)} » sans comprendre ce que la magie y a fait.`,
  etude_de_pied: (f) => `${qui(f)} étudie la plante (Arcanes ${f.mesures?.total}).`,
  portion_goutee: (f) => `${qui(f)} goûte une portion : ${quoi(f)}.`,
  portion_mangee: (f) => `${qui(f)} mange une portion : ${quoi(f)}.`,
  portion_employee: (f) => `${qui(f)} emploie une portion : ${quoi(f)}.`,
  portion_dans_l_ouvrage: (f) => `Une portion de « ${quoi(f)} » entre dans l'ouvrage.`,
  matiere_dans_l_ouvrage: (f) => `« ${quoi(f)} » entre dans l'ouvrage.`,
} satisfies Phrases;
