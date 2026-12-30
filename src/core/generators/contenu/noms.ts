import type { GeneratorData } from "../types";
import { table, tableParPalier } from "./ecrire";

/**
 * V4-259 — Le contenu fourni de l'outil « Noms ». Un prénom se compose d'un
 * début, parfois d'un milieu, et d'une fin qui porte le genre : les débuts et
 * les milieux finissent par une consonne, les milieux et les fins commencent
 * par une voyelle, pour que tout se recolle sans lettre de liaison. V4-324 :
 * les neuf espèces des règles 2024, chacune avec ses sons.
 */

const CULTURES = ["humain", "elfe", "nain", "halfelin", "gnome", "drakeide", "goliath", "orc", "tieffelin"] as const;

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
  // Des sons qui claquent et qui pétillent.
  table("debuts-gnome", mots("Bimb Bizz Clic Dabb Fizz Fnip Gimbl Glimm Jebb Kipp Nackl Nodd Orbl Picc Quibb Rizz Snick Tock Wizz Zapp")),
  table("milieux-gnome", mots("ib er ol ick")),
  tableParPalier("fins-gnome", {
    masculin: mots("o in us elin oc ander ibus"),
    feminin: mots("a ette ina ille enne ola ouille"),
    neutre: mots("i el ou et iz ey"),
  }),
  table(
    "familles-gnome",
    `
      Trois-Rouages
      Ressort-Caché
      Bout-de-Ficelle
      Fume-Alambic
      Presque-Fini
      Vis-de-Travers
      Lunette-Fêlée
      Terrier-Profond
      Souffle-Bougie
      Mille-Tiroirs
      Petit-Tonnerre
      Poche-Percée
      Boussole-Folle
      Recolle-Tout
      Lanterne-Verte
      Tinte-Clochette
      Doigts-Brûlés
      Sept-Brevets
      Blaireau-Savant
      Clef-Perdue
      Écureuil-Pensif
      Une-Dernière-Fois
      Grain-de-Poivre
      Horloge-en-Avance
      Gratte-Racine
      Plan-B`,
  ),
  // Des sons rauques, qui sifflent et raclent.
  table("debuts-drakeide", mots("Akr Azh Bharr Drax Essk Ghar Ixh Jarx Khorr Medr Nazh Orth Phrax Rhaz Skarr Sorr Tazh Vrak Xarr Zeth")),
  table("milieux-drakeide", mots("az or ix ash ur")),
  tableParPalier("fins-drakeide", {
    masculin: mots("ax osh ak or azur ekk ithar"),
    feminin: mots("assa ixa iri ysha ara esh inna"),
    neutre: mots("ir az ul exis ahn oth"),
  }),
  table(
    "familles-drakeide",
    `
      Écaille-Ternie
      Premier-Souffle
      Braise-Ancienne
      Griffe-Patiente
      Serment-d'Airain
      Crête-Haute
      Mue-d'Automne
      Garde-Couvée
      Cendre-Bleue
      Croc-de-Bronze
      Aile-Absente
      Longue-Lignée
      Gorge-de-Givre
      Éclair-Contenu
      Coquille-d'Or
      Venin-Doux
      Parole-Pesée
      Sang-de-Wyrm
      Tient-la-Porte
      Œil-de-Cuivre
      Neuf-Aïeules
      Sans-Trésor
      Fumée-Basse
      Échine-Droite
      Roche-Tiède
      Dernier-Œuf`,
  ),
  // Des voyelles larges, faites pour porter d'une crête à l'autre.
  table("debuts-goliath", mots("Aum Baug Dour Gaunt Haur Ikul Kaoth Keol Kuon Laum Mauk Naol Orov Paoth Rauk Taum Thaun Uthal Vaom Wauk")),
  table("milieux-goliath", mots("ak ul om ath")),
  tableParPalier("fins-goliath", {
    masculin: mots("an oth or akan uk om"),
    feminin: mots("ia ala une oa aya eth"),
    neutre: mots("al ai ion u el"),
  }),
  table(
    "familles-goliath",
    `
      Porte-Neige
      Tombe-Deux-Fois
      Voit-l'Orage
      Épaule-du-Mont
      Marche-Pieds-Nus
      Lance-Rocher
      Compte-les-Cimes
      Dort-Debout
      Mangeur-de-Vent
      Pas-d'Avalanche
      Rit-au-Vide
      Main-de-Pierre
      Cherche-Sentier
      Chasse-le-Bouc
      Haut-Campement
      Souffle-Blanc
      Ne-Recule-Pas
      Dernière-Corde
      Ombre-Longue
      Troisième-Essai
      Cœur-de-Glacier
      Répare-les-Ponts
      Garde-Chèvres
      Plus-Haut-Encore
      Ciel-Fendu
      Heurte-Linteau`,
  ),
  // Des sons courts et sourds, qui finissent net.
  table("debuts-orc", mots("Brug Drokh Durg Ghaz Gorz Grukh Hruk Karg Krub Lurg Murg Nagr Orkh Rukh Skug Thokk Urz Vorg Yazg Zurg")),
  table("milieux-orc", mots("ag ur oz um")),
  tableParPalier("fins-orc", {
    masculin: mots("ash ok ar uk og umm"),
    feminin: mots("a aka ura ekka ishka ola"),
    neutre: mots("i ush ez o am"),
  }),
  table(
    "familles-orc",
    `
      Crâne-Dur
      Hache-Double
      Défense-Cassée
      Loup-Gris
      Tambour-de-Guerre
      Marche-Sans-Fin
      Poing-Fermé
      Mange-Cendre
      Sang-Vif
      Hurle-Tempête
      Tranche-Joug
      Peau-de-Fer
      Feu-de-Camp
      Longue-Rancune
      Grande-Gueule
      Brise-Bouclier
      Os-Recollé
      Veille-la-Horde
      Mâche-Clou
      Dix-Cicatrices
      Ventre-Creux
      Herbe-Rouge
      Frappe-d'Abord
      Parle-Ensuite
      Tente-Noire
      Presque-Calme`,
  ),
  // Des sons d'un vieux latin d'enfer, qui sifflent en fin de mot.
  table("debuts-tieffelin", mots("Akh Baz Cim Dess Ekr Ker Lev Merr Mord Nem Oss Phel Raz Sam Skam Tar Ther Vel Xer Zar")),
  table("milieux-tieffelin", mots("ar em is al er")),
  tableParPalier("fins-tieffelin", {
    masculin: mots("os ius ion as eth iel"),
    feminin: mots("ia ora ista elis aia ith"),
    neutre: mots("is ei yx an or"),
  }),
  table(
    "familles-tieffelin",
    `
      Vaine-Promesse
      Clause-Finale
      Corne-Brisée
      Neuvième-Porte
      Belle-Excuse
      Encens-Froid
      Dette-Ancienne
      Sourire-en-Coin
      Minuit-Passé
      Queue-de-Velours
      Mal-Nommé
      Cierge-Noir
      Signe-Ici
      Rose-de-Soufre
      Quitte-ou-Double
      Bonne-Conduite
      Petit-Scandale
      Ombre-Polie
      Sans-Repentir
      Vin-de-Braise
      Ni-Ange-ni-Bête
      Tout-Compte-Fait
      Miroir-Voilé
      Haute-Flamme
      Rature
      Autre-Chance`,
  ),
];
