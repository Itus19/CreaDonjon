import type { Skill } from "@/src/core/rules/abilities";

/**
 * V4-319 — Les gestes que le moteur sait lire pour les raconter, et les choses
 * ordinaires qu'une phrase peut nommer. Des données, lues par
 * `src/core/plume/gesteDuPersonnage.ts`. Le récit ne reprend que NOS mots
 * (« la porte »), jamais ceux de la phrase tapée.
 *
 * Les termes sont sans accents, à la première personne du présent et à
 * l'infinitif, séparés par « / » (« ouvre/ouvrir »).
 */
export interface EntreeDeGeste {
  termes: readonly string[];
  /** Sans rien de reconnu après lui, ce verbe dirait autre chose (« je prends froid ») : il ne se raconte pas. `true` : tous ses termes. */
  exigent?: true | readonly string[];
  /** Ce n'est pas ce geste quand la suite commence ainsi (« prends garde »). */
  sauf?: readonly string[];
  /** Les compétences dont le jet décide de l'issue de ce geste. */
  tests?: readonly Skill[];
  /** `deplacement` : raconté seulement si le personnage a bien bougé. `parole` : une question y reste une parole. */
  sorte?: "deplacement" | "parole";
}

export const LEXIQUE_DES_GESTES = {
  entrer: { termes: ["entre/entrer", "rentre/rentrer", "penetre/penetrer"], sorte: "deplacement" },
  sortir: { termes: ["sors/sortir", "ressors/ressortir", "quitte/quitter", "m'en vais/m'en aller"], sauf: ["mon", "ma", "mes", "une", "un", "le", "l'"], sorte: "deplacement" },
  monter: { termes: ["monte/monter", "remonte/remonter"], sorte: "deplacement" },
  descendre: { termes: ["descends/descendre", "redescends/redescendre"], sorte: "deplacement" },
  aller: {
    termes: ["vais/aller", "retourne/retourner", "rejoins/rejoindre", "regagne/regagner", "gagne/gagner", "me rends/me rendre", "me dirige/me diriger", "passe/passer", "file/filer", "cours/courir", "marche/marcher"],
    sorte: "deplacement",
  },
  approcher: { termes: ["m'approche/m'approcher", "approche/approcher", "m'avance/m'avancer", "avance/avancer"] },
  suivre: { exigent: true, termes: ["suis/suivre", "emboite le pas/emboiter le pas"], sauf: ["un", "une", "en", "tres", "trop", "pret", "prete", "dans", "sur", "la", "le", "les traces"] },
  s_asseoir: { termes: ["m'assieds/m'asseoir", "m'assois/m'assoir", "m'installe/m'installer", "m'attable/m'attabler", "prends place/prendre place"] },
  se_lever: { termes: ["me leve/me lever", "me releve/me relever"] },
  attendre: { termes: ["attends/attendre", "patiente/patienter", "reste la/rester la"] },
  se_reposer: { termes: ["me repose/me reposer", "dors/dormir", "me couche/me coucher", "m'allonge/m'allonger", "fais une pause/faire une pause"] },
  manger: { termes: ["mange/manger", "dine/diner", "dejeune/dejeuner", "soupe/souper", "goute/gouter"] },
  boire: { termes: ["bois/boire", "trinque/trinquer", "avale/avaler"] },
  ouvrir: { exigent: true, termes: ["ouvre/ouvrir", "entrouvre/entrouvrir", "deverrouille/deverrouiller"], sauf: ["les yeux", "la bouche", "l'oeil", "le combat"] },
  fermer: { exigent: true, termes: ["ferme/fermer", "referme/refermer", "verrouille/verrouiller"], sauf: ["les yeux", "la bouche"] },
  toquer: { termes: ["toque/toquer", "frappe a la porte/frapper a la porte", "frappe a/frapper a", "cogne a la porte/cogner a la porte", "sonne/sonner"] },
  fouiller: { exigent: ["cherche", "chercher", "recherche", "rechercher"], termes: ["fouille/fouiller", "cherche/chercher", "recherche/rechercher", "farfouille/farfouiller"], sauf: ["a", "des traces", "une piste", "les traces"], tests: ["investigation", "perception"] },
  examiner: { termes: ["examine/examiner", "inspecte/inspecter", "etudie/etudier", "analyse/analyser", "identifie/identifier", "dechiffre/dechiffrer"], tests: ["investigation", "arcana", "history", "religion", "nature", "medicine"] },
  observer: {
    termes: ["observe/observer", "regarde/regarder", "contemple/contempler", "toise/toiser", "detaille/detailler", "determine/determiner", "evalue/evaluer", "devisage/devisager"],
    tests: ["perception", "insight", "investigation"],
  },
  guetter: { termes: ["guette/guetter", "scrute/scruter", "surveille/surveiller", "monte la garde/monter la garde"], tests: ["perception"] },
  ecouter: { termes: ["ecoute/ecouter", "tends l'oreille/tendre l'oreille"], tests: ["perception"] },
  prendre: { exigent: true, termes: ["prends/prendre", "ramasse/ramasser", "saisis/saisir", "attrape/attraper", "empoigne/empoigner", "recupere/recuperer"], sauf: ["garde", "soin", "place", "conge", "son temps", "mon temps", "la fuite", "peur", "la parole"] },
  poser: { exigent: true, termes: ["pose/poser", "depose/deposer", "lache/lacher"], sauf: ["une question", "la question", "des questions", "ma question"] },
  donner: { exigent: true, termes: ["donne/donner", "offre/offrir", "tends/tendre", "remets/remettre", "rends/rendre", "restitue/restituer", "rapporte/rapporter", "fais l'aumone/faire l'aumone", "fais la charite/faire la charite"], sauf: ["l'oreille", "visite", "compte", "hommage", "grace", "les armes", "un coup", "l'assaut", "la parole"] },
  acheter: { termes: ["achete/acheter", "commande/commander", "loue/louer"], sauf: ["les services"] },
  vendre: { termes: ["vends/vendre", "revends/revendre"], sauf: ["la meche"] },
  payer: { exigent: ["regle", "regler", "solde", "solder"], termes: ["paie/payer", "paye/payer", "regle/regler", "solde/solder", "rembourse/rembourser"] },
  engager: { exigent: true, termes: ["engage/engager", "embauche/embaucher", "recrute/recruter", "loue les services/louer les services"], sauf: ["la conversation", "le combat", "la discussion"] },
  congedier: { termes: ["congedie/congedier", "renvoie/renvoyer", "licencie/licencier"] },
  parler: { termes: ["parle/parler", "dis/dire", "reponds/repondre", "raconte/raconter", "explique/expliquer", "crie/crier", "murmure/murmurer", "chuchote/chuchoter", "m'adresse/m'adresser", "discute/discuter", "bavarde/bavarder"], sorte: "parole" },
  demander: { termes: ["demande/demander", "interroge/interroger", "questionne/questionner", "pose une question/poser une question", "pose la question/poser la question", "pose des questions/poser des questions", "me renseigne/me renseigner"], sauf: ["pardon"], sorte: "parole" },
  saluer: { termes: ["salue/saluer", "dis bonjour/dire bonjour", "dis bonsoir/dire bonsoir", "m'incline/m'incliner"], sorte: "parole" },
  remercier: { termes: ["remercie/remercier", "dis merci/dire merci"], sorte: "parole" },
  prendre_conge: { termes: ["prends conge/prendre conge", "dis au revoir/dire au revoir"], sorte: "parole" },
  appeler: { termes: ["appelle/appeler", "interpelle/interpeller", "hele/heler", "fais signe/faire signe"], sorte: "parole" },
  s_excuser: { termes: ["m'excuse/m'excuser", "presente mes excuses/presenter mes excuses", "fais mes excuses/faire mes excuses", "demande pardon/demander pardon"], sorte: "parole" },
  complimenter: { termes: ["complimente/complimenter", "felicite/feliciter"], sorte: "parole" },
  insulter: { termes: ["insulte/insulter", "injurie/injurier", "me moque/me moquer", "traite de/traiter de", "traite d'/traiter d'", "crache dessus/cracher dessus", "crache sur/cracher sur", "crache au visage/cracher au visage"], sorte: "parole" },
  persuader: { termes: ["persuade/persuader", "convaincs/convaincre", "negocie/negocier", "marchande/marchander", "insiste/insister", "supplie/supplier", "rassure/rassurer"], tests: ["persuasion"], sorte: "parole" },
  intimider: { termes: ["intimide/intimider", "menace/menacer"], tests: ["intimidation"], sorte: "parole" },
  mentir: { termes: ["mens/mentir", "bluffe/bluffer", "dupe/duper", "trompe/tromper", "escroque/escroquer", "arnaque/arnaquer", "fais croire/faire croire", "pretends/pretendre", "fais semblant/faire semblant"], sauf: ["d'"], tests: ["deception"], sorte: "parole" },
  sonder: { exigent: ["devine", "deviner"], termes: ["jauge/jauger", "sonde/sonder", "devine/deviner"], tests: ["insight"] },
  attaquer: {
    exigent: true, termes: ["attaque/attaquer", "frappe/frapper", "cogne/cogner", "tape/taper", "tranche/trancher", "transperce/transpercer", "poignarde/poignarder", "fracasse/fracasser", "assene/assener", "assomme/assommer", "decoche/decocher", "tire/tirer", "gifle/gifler"],
    sauf: ["la chaise", "une chaise", "le rideau", "la porte"],
  },
  lancer_un_sort: { termes: ["incante/incanter", "invoque/invoquer", "canalise/canaliser"] },
  se_cacher: { termes: ["me cache/me cacher", "me faufile/me faufiler", "me planque/me planquer", "me dissimule/me dissimuler", "me camoufle/me camoufler", "me glisse dans l'ombre/me glisser dans l'ombre"], tests: ["stealth"] },
  dissimuler: { exigent: true, termes: ["cache/cacher", "dissimule/dissimuler", "couvre/couvrir", "recouvre/recouvrir", "camoufle/camoufler", "planque/planquer", "enfouis/enfouir"], tests: ["sleight_of_hand", "stealth"] },
  crocheter: { termes: ["crochete/crocheter", "force la serrure/forcer la serrure", "force le cadenas/forcer le cadenas"], tests: ["sleight_of_hand"] },
  voler: { exigent: true, termes: ["vole/voler", "derobe/derober", "subtilise/subtiliser", "escamote/escamoter", "chaparde/chaparder", "chipe/chiper", "fais les poches/faire les poches"], sauf: ["au secours", "vers", "dans"], tests: ["sleight_of_hand"] },
  enfoncer: { exigent: true, termes: ["enfonce/enfoncer", "defonce/defoncer", "force/forcer", "brise/briser", "casse/casser", "arrache/arracher"], tests: ["athletics"] },
  soulever: { exigent: true, termes: ["souleve/soulever", "deplace/deplacer", "pousse/pousser", "tire sur/tirer sur"], sauf: ["un cri"], tests: ["athletics"] },
  escalader: { termes: ["escalade/escalader", "grimpe/grimper"], tests: ["athletics", "acrobatics"] },
  sauter: { termes: ["saute/sauter", "bondis/bondir"], sauf: ["le repas", "un repas", "de joie", "le petit"], tests: ["athletics", "acrobatics"] },
  nager: { termes: ["nage/nager", "plonge/plonger"], sauf: ["la main", "ma main", "les mains"], tests: ["athletics"] },
  esquiver: { termes: ["esquive/esquiver", "me contorsionne/me contorsionner", "marche en equilibre/marcher en equilibre"], tests: ["acrobatics"] },
  soigner: { termes: ["soigne/soigner", "panse/panser", "stabilise/stabiliser"], tests: ["medicine"] },
  aider: { termes: ["aide/aider", "secours/secourir", "porte secours/porter secours", "prete main-forte/preter main-forte", "prete main forte/preter main forte", "donne un coup de main/donner un coup de main"] },
  proteger: { termes: ["protege/proteger", "defends/defendre", "m'interpose/m'interposer", "fais rempart/faire rempart"] },
  liberer: { exigent: true, termes: ["libere/liberer", "delivre/delivrer", "detache/detacher", "defais ses liens/defaire ses liens"] },
  pister: { termes: ["piste/pister", "traque/traquer", "cherche des traces/chercher des traces", "suis les traces/suivre les traces"], tests: ["survival"] },
  amadouer: { exigent: true, termes: ["amadoue/amadouer", "dresse/dresser", "apaise/apaiser", "caresse/caresser", "calme/calmer"], sauf: ["l'oreille", "la table", "le camp"], tests: ["animal_handling"] },
  se_produire: { termes: ["chante/chanter", "danse/danser", "joue du/jouer du", "joue de la/jouer de la", "joue un air/jouer un air", "joue un morceau/jouer un morceau"], tests: ["performance"] },
  se_souvenir: { termes: ["me souviens/me souvenir", "me rappelle/me rappeler", "reflechis/reflechir"], tests: ["history", "arcana", "religion", "nature"] },
  lire: { termes: ["lis/lire", "feuillette/feuilleter"] },
  allumer: { termes: ["allume/allumer", "rallume/rallumer"] },
  eteindre: { termes: ["eteins/eteindre", "souffle la bougie/souffler la bougie", "mouche la chandelle/moucher la chandelle"] },
  // Jamais lu dans une phrase : ce que le moteur dit d'un test que rien d'autre ne raconte.
  s_essayer: { termes: [] },
} as const satisfies Record<string, EntreeDeGeste>;
export type VerbeDeGeste = keyof typeof LEXIQUE_DES_GESTES;

/** Le geste d'une compétence, quand la phrase n'en a pas donné (« jet d'Histoire »). */
export const GESTE_D_UNE_COMPETENCE: Readonly<Record<Skill, VerbeDeGeste>> = {
  acrobatics: "esquiver", animal_handling: "amadouer", arcana: "examiner", athletics: "s_essayer", deception: "mentir", history: "se_souvenir",
  insight: "sonder", intimidation: "intimider", investigation: "fouiller", medicine: "soigner", nature: "examiner", perception: "observer",
  performance: "se_produire", persuasion: "persuader", religion: "se_souvenir", sleight_of_hand: "s_essayer", stealth: "s_essayer", survival: "pister",
};

/** Des choses ordinaires : le mot qu'une phrase emploie (sans accents), puis ce que le récit écrit. */
export const CHOSES_DU_GESTE: Readonly<Record<string, string>> = {
  porte: "la porte", portes: "les portes", portail: "le portail", grille: "la grille", fenetre: "la fenêtre", volet: "le volet", volets: "les volets", trappe: "la trappe", serrure: "la serrure", cadenas: "le cadenas", verrou: "le verrou",
  coffre: "le coffre", coffret: "le coffret", armoire: "l'armoire", tiroir: "le tiroir", tiroirs: "les tiroirs", placard: "le placard", commode: "la commode", malle: "la malle", caisse: "la caisse", caisses: "les caisses", tonneau: "le tonneau", tonneaux: "les tonneaux", sac: "le sac", bourse: "la bourse",
  table: "la table", chaise: "la chaise", banc: "le banc", tabouret: "le tabouret", comptoir: "le comptoir", lit: "le lit", bureau: "le bureau", etagere: "l'étagère", etageres: "les étagères", bibliotheque: "la bibliothèque", tapis: "le tapis", rideau: "le rideau", rideaux: "les rideaux", tableau: "le tableau", miroir: "le miroir",
  cheminee: "la cheminée", atre: "l'âtre", feu: "le feu", torche: "la torche", lanterne: "la lanterne", bougie: "la bougie", chandelle: "la chandelle", lampe: "la lampe",
  mur: "le mur", murs: "les murs", muraille: "la muraille", toit: "le toit", plafond: "le plafond", sol: "le sol", plancher: "le plancher", escalier: "l'escalier", echelle: "l'échelle", corde: "la corde", poutre: "la poutre", planche: "la planche", levier: "le levier",
  falaise: "la falaise", rocher: "le rocher", arbre: "l'arbre", buisson: "le buisson", buissons: "les buissons", riviere: "la rivière", ruisseau: "le ruisseau", fosse: "le fossé", ravin: "le ravin", puits: "le puits", fontaine: "la fontaine", pont: "le pont",
  livre: "le livre", livres: "les livres", lettre: "la lettre", parchemin: "le parchemin", carte: "la carte", registre: "le registre", affiche: "l'affiche", panneau: "le panneau", cle: "la clé", clef: "la clé", cles: "les clés", clefs: "les clés",
  statue: "la statue", autel: "l'autel", tombeau: "le tombeau", tombe: "la tombe", blason: "le blason", gravure: "la gravure", inscription: "l'inscription", inscriptions: "les inscriptions", rune: "la rune", runes: "les runes",
  cadavre: "le cadavre", corps: "le corps", cheval: "le cheval", chevaux: "les chevaux", chien: "le chien", chat: "le chat", loup: "le loup", mule: "la mule", ane: "l'âne", ours: "l'ours", charrette: "la charrette",
  chope: "la chope", verre: "le verre", assiette: "l'assiette", bouteille: "la bouteille", potion: "la potion", plante: "la plante", plantes: "les plantes", champignon: "le champignon", champignons: "les champignons",
  piece: "la pièce", salle: "la salle", chambre: "la chambre", couloir: "le couloir", cuisine: "la cuisine", cave: "la cave", cellier: "le cellier", ruelle: "la ruelle", foule: "la foule",
};
