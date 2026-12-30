import type { Couche } from "../../src/core/worldgen/history/sim/couches";
import type { Origine, Rangement } from "./releve";

/**
 * V4-262 — D'où vient chaque phrase montrée, rangée par couche du pas annuel
 * quand son contenu en dépend, sinon par ce qui la produit. Le premier motif
 * qui convient l'emporte ; ce que rien ne range s'affiche « à ranger ». C'est
 * le brouillon de la table de V4-263, qui le corrigera ligne à ligne.
 */
const ev = (genres: string, couche: Couche): readonly [RegExp, Origine] => [new RegExp(`^core/worldgen/events#\\w+:(${genres})\\|`), couche];

export const RANGEMENT: Rangement = [
  // Les événements de l'heure et de la semaine : tirés du régime et de l'état de la ville, donc de la couche qui les règle.
  ev("disette", "recoltes"),
  ev("epidemie", "population"),
  ev("incendie", "catastrophes"),
  ev("refugies", "guerres"),
  ev("foire|marchand_arrive", "economie"),
  ev("marche_noir|menaces_d_usurier", "vice"),
  ev("emeute|greve|patrouille|controle_de_garde|arrestation|complot_decouvert|reunion_secrete|rumeur_politique|pot_de_vin", "politique"),
  ev("execution_publique|chatiment_public|rixe|duel|vendetta|bagarre_de_joueurs|coups_dans_un_foyer|enlevement", "violences"),
  ev("travail_force", "servitude"),
  ev("couple_au_grand_jour|union_punie|liaison_decouverte|dispute_de_couple", "moeurs"),
  ev("offrande_au_temple|preche_de_rue", "religions"),
  ev("mendiant_chasse|mariage_notable|mort_notable", "societe"),
  [/^core\/worldgen\/events#/, "présent"],
  // Ce qui a changé depuis la dernière visite, et les récits qu'on fait du passé.
  [/history\/(visite|recits|pagesDesLieux|rattrapage)#.*\|.*(tempête|incendie|crue|séisme|éruption|sauterelles)/i, "catastrophes"],
  [/history\/(visite|recits|pagesDesLieux|rattrapage)#.*\|.*(famine|disette|greniers)/i, "recoltes"],
  [/history\/(visite|recits|pagesDesLieux|rattrapage)#.*\|.*(malad|peste|épidémie|fièvre|habitants|population|peuplée|vidée)/i, "population"],
  [/history\/(visite|recits|pagesDesLieux|rattrapage)#.*\|.*(morts|guerre|bataille|siège|pris|brûlé|querelle|armée|bannière|assaut)/i, "guerres"],
  [/^core\/entities\/premierePhrase#.*\|.*(morts|guerre|bataille|querelle)/i, "guerres"],
  [/la guerre entre .* et /i, "guerres"],
  [/history\/recits#.*\|.*(épée|couronne|règne|roi|reine|trône)/i, "regnes"],
  // Les prix, les pénuries, les étals.
  [/^core\/economie\/.*\|.*(loi|taxe|interdit|réquisition|prix officiel|monopole|régie)/i, "edits"],
  [/^core\/economie\/.*\|.*(monnaie|pièces)/i, "monnaie"],
  [/^core\/economie\//, "economie"],
  [/comptoir#entendreUneRumeur/, "economie"],
  [/voyage\/passages#.*\|.*(sévit la guerre|fuient la guerre)/i, "guerres"],
  // La route : son trafic, ses bandes, ses bêtes, ses portes.
  [/voyage\/(bandes|imprevus|phrases)#.*\|.*(bande|brigand|embuscade|détrouss|rançon)/i, "bandes"],
  [/voyage.*\|.*(péage|taxe|octroi)/i, "edits"],
  [/^core\/nature\//, "nature"],
  [/voyage\/(passages|relais)#/, "routes"],
  [/voyage.*\|.*(convoi|caravane|croise|fréquenté|relais|patrouille|entretenu)/i, "routes"],
  [/#phrase.*Trafic/, "routes"],
  [/\|.*(la guilde marchande y fixe|les guildes y)/i, "societe"],
  [/^core\/worldgen\/(loi|reponses)#/, "politique"],
  [/^core\/worldgen\/(vice|lieuxDuVice)#/, "vice"],
  [/^core\/worldgen\/(violence|violenceEnVille)#/, "violences"],
  [/^core\/worldgen\/(servitude|servitudeEnVille)#/, "servitude"],
  [/^core\/worldgen\/(societe|societeEnVille)#/, "societe"],
  [/^core\/worldgen\/(moeurs|intime|intimeEnVille)#/, "moeurs"],
  [/^core\/worldgen\/puissances#/, "puissances"],
  [/^core\/worldgen\/courants#/, "courants"],
  // Le reste : la ville au présent, le personnage, et les mots eux-mêmes.
  [/^core\/(rules\/(presentsDuTour|savoirDesSujets|parolesDuTour|ouverture)|reputation|intrigues|worldgen)\//, "présent"],
  [/^core\/rules\/(presentsDuTour|savoirDesSujets|parolesDuTour|ouverture)#/, "présent"],
  [/^server\/services\/(conversation|npcChecks|turnFil|blocks|justice)#/, "présent"],
  [/voyage/, "personnage"],
  [/^core\/plume\/|texteDeScene#/, "langue"],
  // Un mot seul (« Voilà. », « Écoute. ») est trop court pour qu'on en suive la source.
  [/^\(source inconnue\):\|\S+( \?)?$/, "langue"],
  [/^(core\/rules|server\/services)\//, "personnage"],
  [/^core\/entities\//, "présent"],
];
