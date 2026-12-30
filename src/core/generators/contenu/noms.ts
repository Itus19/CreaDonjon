import type { GeneratorData } from "../types";
import { table, tableParPalier } from "./ecrire";

/**
 * V4-259 — Le contenu fourni de l'outil « Noms ». Un prénom se compose d'un
 * début, parfois d'un milieu, et d'une fin qui porte le genre : les débuts et
 * les milieux finissent par une consonne, les milieux et les fins commencent
 * par une voyelle, pour que tout se recolle sans lettre de liaison.
 */

const CULTURES = ["humain", "elfe", "nain", "halfelin"] as const;

export const SECTIONS_NOMS: readonly GeneratorData[] = CULTURES.map((c) => ({
  key: `noms-${c}`,
  slots: [
    {
      key: "prenom",
      fragments: { starts: `debuts-${c}`, mids: `milieux-${c}`, ends: `fins-${c}` },
      tier: { axis: "genre", match: "exact", target: "{genre}" },
    },
    { key: "famille", table: `familles-${c}` },
  ],
  template: "{prenom} {famille}",
}));

const mots = (liste: string) => liste.split(/\s+/).filter(Boolean).join("\n");

export const TABLES_NOMS = [
  table("debuts-humain", mots("Al Aud Bald Ber Cor Dor Ed Fen Ferr Gar Guill Hel Is Jor Len Mar Mel Nor Os Per Quent Ren Rol Sav Sim Thib Tib Ul Val Yv")),
  table("milieux-humain", mots("an el er in ol or ar im")),
  tableParPalier("fins-humain", {
    masculin: mots("ard aud ian ic ien in oin on ert ias ore olf ier an"),
    feminin: mots("aude ane elle ette ia iane ine ise ienne ote ance ille ora ée"),
    neutre: mots("ael el is ys ane ie aël ix ey ile"),
  }),
  table(
    "familles-humain",
    `
      Boisjoli
      Prudhomme
      Valombre
      Desroches
      Tournemire
      Lefauconnier
      Grandpré
      Malaterre
      Chantelouve
      Roquefort
      Prêt-à-Boire
      Passelune
      Fontclaire
      Courtepaille
      Beaufétu
      Cassegrain
      Trousselard
      Vaucendre
      Brisefer
      Montorgueil
      Duponceau
      Hautecombe
      Sansavoir
      Mauvoisin
      Piedargent
      Rochebrune
      Taillevent
      Vire-au-Large
      Petitjean-le-Grand
      Clairmarais
      Tirelarigot
      Cuisseau`,
  ),
  table("debuts-elfe", mots("Ael Ar Cael Eil El Faer Gal Il Ith Laer Lin Mir Nael Quel Ser Syl Thal Vael Yl Zeph")),
  table("milieux-elfe", mots("an ar el ir ith or un al")),
  tableParPalier("fins-elfe", {
    masculin: mots("andir ar as ian ion ior olas orn ath eron ael"),
    feminin: mots("ariel iana iel ira issa ynn yra ena aëlle ielle una"),
    neutre: mots("ael ai is ys iën ilen ume aë yn"),
  }),
  table(
    "familles-elfe",
    `
      Feuillargent
      Chante-Rosée
      Lunedor
      Brisevent
      Vertemousse
      Étoile-Tardive
      Feuillage-Éternel
      Murmure-du-Soir
      Clairsource
      Pas-de-Brume
      Nuit-d'Ambre
      Ronce-Pâle
      Aubépine
      Longue-Mémoire
      Trois-Siècles-de-Retard
      Fil-de-Givre
      Saulepleur
      Corbevent
      Arc-Patient
      Rosebraise
      Ombre-Douce
      Haute-Ramure
      Soupir-des-Cimes
      Belle-Oreille
      Écorce-Blanche
      Printemps-Dernier`,
  ),
  table("debuts-nain", mots("Bal Bor Brom Dur Dwal Gar Gim Grun Gunn Hild Kar Krag Nor Rag Thor Thrag Tor Ulf Vond Bruld")),
  table("milieux-nain", mots("ag am ig or ur und")),
  tableParPalier("fins-nain", {
    masculin: mots("ain ek ic in ok ogrim ur us orin ulf"),
    feminin: mots("a edis ilda ina una ette unn ora ild ys"),
    neutre: mots("ar e i un ik em ost"),
  }),
  table(
    "familles-nain",
    `
      Poing-de-Granit
      Barbe-de-Cuivre
      Brise-Enclume
      Marteau-Lent
      Forgefeu
      Chope-Profonde
      Tête-de-Mule
      Pioche-d'Argent
      Fend-la-Roche
      Creuse-Encore
      Compte-Juste
      Braise-Dormante
      Casque-Bas
      Longue-Galerie
      Trois-Tonneaux
      Cœur-de-Fonte
      Porte-Close
      Grand-Soufflet
      Rumine-Pierre
      Sourcil-Noir
      Veine-d'Or
      Sept-Filons
      Barbe-au-Bol
      Jamais-Quitte
      Bouclier-Sourd
      Plafond-Trop-Haut`,
  ),
  table("debuts-halfelin", mots("Bod Cam Corn Dod Fil Lob Mer Mil Nib Per Pip Pom Ros Tam Tob Wil Bram Hob")),
  table("milieux-halfelin", mots("il in ol er am")),
  tableParPalier("fins-halfelin", {
    masculin: mots("o in ec ert oric ibald on ouin ard"),
    feminin: mots("a ette ine elle inette ia ouette ina ée"),
    neutre: mots("ie y ou el i inou"),
  }),
  table(
    "familles-halfelin",
    `
      Pied-Léger
      Bontrou
      Six-Repas-par-Jour
      Bellecolline
      Doux-Matelas
      Panse-Heureuse
      Pain-Chaud
      Courte-Échelle
      Vert-Talus
      Croque-Noisette
      Bonne-Poêle
      Fond-de-Marmite
      Tabac-Blond
      Haie-Fleurie
      Deux-Desserts
      Ronde-Porte
      Pomme-Sûre
      Fin-Gosier
      Tisane-Tiède
      Grand-Jardin
      Bas-de-Laine
      Plume-au-Vent
      Cache-Beurre
      Rit-sous-Cape
      Tarte-au-Bord
      Point-Pressé`,
  ),
];
