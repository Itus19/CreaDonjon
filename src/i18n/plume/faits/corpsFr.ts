import { contre, quoi, qui, reussi, type Phrases } from "./morceaux";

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
} satisfies Phrases;
