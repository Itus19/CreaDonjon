import type { Motive } from "../psyche/motives";
import { zIntrigueTemplate, type IntrigueTemplate, type IntrigueTemplateInput, type RoleCondition } from "./template";

/**
 * V3.2-110 — La banque des gabarits de départ (specs/intrigues.md §4, ADR 0127).
 *
 * Vingt intrigues ordinaires d'une ville médiévale-fantastique, une ou deux
 * par motif. Ce sont des données de jeu, comme les archétypes de vie
 * (`src/core/worldgen/archetypes.ts`) : pas du contenu de règles, rien qui
 * vienne d'un livre. La variété ne vient pas de leur nombre mais du casting :
 * la même vengeance, distribuée entre un forgeron et un garde ou entre deux
 * nobles, ne raconte pas la même histoire.
 *
 * Chaque gabarit a au moins une issue où le personnage peut intervenir :
 * c'est l'indice d'une étape, qu'il peut trouver, qui ouvre le contact
 * (V3.2-112).
 *
 * Les libellés sont provisoires : l'IA les habille à la naissance de
 * l'intrigue (V3.2-111), avec les noms des personnes distribuées.
 */

const instigateur = (label: string, motives: Motive[], extra: RoleCondition[] = []) => ({
  key: "instigateur",
  kind: "instigator" as const,
  label,
  conditions: [{ kind: "motive" as const, in: motives }, ...extra],
});

const RAW: IntrigueTemplateInput[] = [
  {
    key: "complot_contre_le_pouvoir",
    label: "Complot contre le pouvoir",
    summary: "Un ambitieux rallie des mécontents pour renverser celui qui gouverne la ville.",
    weight: 6,
    siteConditions: [{ kind: "regime", aggregate: "legitimacy", max: -20 }],
    roles: [
      instigateur("Conjuré", ["conquest"]),
      { key: "cible", kind: "target", label: "Le pouvoir en place", conditions: [{ kind: "archetype", in: ["noble"] }, { kind: "relation", types: ["rival_of", "hates"], to: "instigateur", direction: "any" }] },
      { key: "complice", kind: "accomplice", label: "Le bras armé", conditions: [{ kind: "archetype", in: ["garde", "malfrat"] }, { kind: "no_relation", types: ["serves"], to: "cible" }] },
      { key: "temoin", kind: "witness", label: "Celui qui a entendu", optional: true, playerEligible: true, conditions: [{ kind: "archetype", in: ["personnel_de_lieu", "pilier_de_bar"] }] },
    ],
    stages: [
      { key: "ralliement", label: "Les conjurés se comptent", weeks: { min: 2, max: 4 }, clues: [{ key: "reunion_nocturne", label: "Des réunions tardives dans l'arrière-salle d'une taverne", on: { place: "tavern" }, difficulty: "medium" }] },
      { key: "armes", label: "On réunit des armes", weeks: { min: 1, max: 3 }, clues: [{ key: "armes_cachees", label: "Des armes qui ne sont pas à leur place", on: { role: "complice" }, difficulty: "hard" }], effects: [{ kind: "regime", aggregate: "stability", delta: -5 }] },
      { key: "coup", label: "Le coup de force", weeks: { min: 1, max: 1 }, clues: [{ key: "mot_de_passe", label: "Un mot de passe qui circule", on: { role: "temoin" }, difficulty: "easy" }] },
    ],
    outcomes: {
      success: [{ kind: "state", role: "cible", state: "dead" }, { kind: "regime", aggregate: "stability", delta: -20 }],
      failure: [{ kind: "state", role: "instigateur", state: "imprisoned" }, { kind: "regime", aggregate: "grip", delta: 10 }],
    },
  },
  {
    key: "dette_impayee",
    label: "La dette impayée",
    summary: "Un créancier perd patience et décide de se payer autrement.",
    roles: [
      instigateur("Créancier", ["wealth", "comfort"]),
      { key: "debiteur", kind: "target", label: "Le débiteur", conditions: [{ kind: "archetype", in: ["joueur", "pilier_de_bar", "artisan", "journalier"] }, { kind: "relation", types: ["knows", "serves"], to: "instigateur", direction: "any" }] },
      { key: "homme_de_main", kind: "accomplice", label: "L'homme de main", optional: true, conditions: [{ kind: "archetype", in: ["malfrat"] }] },
    ],
    stages: [
      { key: "relance", label: "Les relances", weeks: { min: 1, max: 3 }, clues: [{ key: "reconnaissance_de_dette", label: "Une reconnaissance de dette froissée", on: { role: "debiteur" }, difficulty: "easy" }], effects: [{ kind: "attitude", from: "debiteur", toward: "instigateur", fear: 10 }] },
      { key: "menaces", label: "Les menaces", weeks: { min: 1, max: 2 }, clues: [{ key: "porte_marquee", label: "Une marque peinte sur la porte du débiteur", on: { place: "home", of: "debiteur" }, difficulty: "easy" }], effects: [{ kind: "attitude", from: "debiteur", toward: "instigateur", fear: 15, affinity: -10 }] },
      { key: "saisie", label: "La saisie", weeks: { min: 1, max: 2 } },
    ],
    outcomes: {
      success: [{ kind: "state", role: "debiteur", state: "ruined" }],
      failure: [{ kind: "attitude", from: "instigateur", toward: "debiteur", affinity: -15 }],
    },
  },
  {
    key: "heritage_conteste",
    label: "L'héritage contesté",
    summary: "Un frère ou une sœur veut tout l'héritage, et l'autre est de trop.",
    roles: [
      instigateur("Héritier avide", ["wealth", "conquest"]),
      { key: "rival", kind: "target", label: "L'autre héritier", conditions: [{ kind: "relation", types: ["sibling_of", "half_sibling_of"], to: "instigateur", direction: "any" }] },
      { key: "notaire", kind: "accomplice", label: "Le témoin acheté", optional: true, conditions: [{ kind: "archetype", in: ["pretre", "marchand_etabli", "noble"] }] },
    ],
    stages: [
      { key: "faux_testament", label: "Un testament refait", weeks: { min: 1, max: 3 }, clues: [{ key: "encre_fraiche", label: "Un testament à l'encre trop fraîche", on: { role: "notaire" }, difficulty: "hard" }] },
      { key: "discredit", label: "On salit l'autre héritier", weeks: { min: 1, max: 3 }, clues: [{ key: "rumeur_batard", label: "Une rumeur sur sa naissance", on: { place: "market" }, difficulty: "easy" }], effects: [{ kind: "attitude", from: "rival", toward: "instigateur", trust: -20 }] },
      { key: "partage", label: "Le partage", weeks: { min: 1, max: 2 } },
    ],
    outcomes: {
      success: [{ kind: "state", role: "rival", state: "ruined" }, { kind: "relation", from: "rival", type: "hates", to: "instigateur" }],
      failure: [{ kind: "relation", from: "rival", type: "hates", to: "instigateur" }],
    },
  },
  {
    key: "rivalite_de_guildes",
    label: "La rivalité de métier",
    summary: "Deux maîtres du même métier se disputent la clientèle, puis la réputation, puis davantage.",
    roles: [
      instigateur("Maître jaloux", ["reputation", "wealth"], [{ kind: "archetype", in: ["artisan", "marchand_etabli"] }]),
      { key: "concurrent", kind: "target", label: "Le concurrent", conditions: [{ kind: "relation", types: ["rival_of"], to: "instigateur", direction: "any" }] },
      { key: "apprenti", kind: "accomplice", label: "L'apprenti retourné", optional: true, conditions: [{ kind: "relation", types: ["works_at", "serves"], to: "concurrent", direction: "out" }] },
    ],
    stages: [
      { key: "prix", label: "La guerre des prix", weeks: { min: 2, max: 4 }, effects: [{ kind: "regime", aggregate: "cohesion", delta: -2 }] },
      { key: "sabotage", label: "Un sabotage", weeks: { min: 1, max: 3 }, clues: [{ key: "outil_brise", label: "Un outil brisé net, pas usé", on: { place: "work" }, difficulty: "medium" }] },
      { key: "incendie", label: "L'atelier brûle", weeks: { min: 1, max: 2 }, clues: [{ key: "odeur_d_huile", label: "Une odeur d'huile dans les cendres", on: { place: "work" }, difficulty: "medium" }] },
    ],
    outcomes: {
      success: [{ kind: "state", role: "concurrent", state: "ruined" }],
      failure: [{ kind: "attitude", from: "concurrent", toward: "instigateur", respect: -20, affinity: -20 }],
    },
  },
  {
    key: "vengeance_ancienne",
    label: "La vengeance",
    summary: "Quelqu'un n'a jamais pardonné un tort, et le moment est venu.",
    weight: 12,
    roles: [
      instigateur("Vengeur", ["revenge"]),
      { key: "cible", kind: "target", label: "Celui qui a fait le tort", playerEligible: true, conditions: [{ kind: "relation", types: ["hates"], to: "instigateur", direction: "in" }] },
      { key: "allie", kind: "ally", label: "Un proche de la cible", optional: true, playerEligible: true, conditions: [{ kind: "relation", types: ["friend_of", "married_to", "parent_of", "sibling_of"], to: "cible", direction: "any" }] },
    ],
    stages: [
      { key: "guet", label: "Le guet", weeks: { min: 1, max: 4 }, clues: [{ key: "silhouette", label: "Une silhouette qui revient chaque soir sous la même fenêtre", on: { place: "street", of: "cible" }, difficulty: "medium" }] },
      { key: "preparatifs", label: "Les préparatifs", weeks: { min: 1, max: 2 }, clues: [{ key: "lame_achetee", label: "Une lame achetée sans marchander", on: { role: "instigateur" }, difficulty: "medium" }] },
      { key: "frappe", label: "La frappe", weeks: { min: 1, max: 1 } },
    ],
    outcomes: {
      success: [{ kind: "state", role: "cible", state: "dead" }, { kind: "state", role: "instigateur", state: "fled" }],
      failure: [{ kind: "state", role: "instigateur", state: "imprisoned" }],
    },
  },
  {
    key: "chantage",
    label: "Le chantage",
    summary: "Quelqu'un connaît un secret honteux et le monnaie.",
    roles: [
      instigateur("Maître chanteur", ["wealth", "conquest"]),
      { key: "victime", kind: "victim", label: "Celui qu'on fait chanter", conditions: [{ kind: "relation", types: ["knows"], to: "instigateur", direction: "any" }, { kind: "archetype", in: ["noble", "marchand_etabli", "pretre", "garde"] }] },
    ],
    stages: [
      { key: "lettre", label: "La première lettre", weeks: { min: 1, max: 2 }, clues: [{ key: "lettre_anonyme", label: "Une lettre anonyme brûlée à moitié", on: { role: "victime" }, difficulty: "medium" }], effects: [{ kind: "attitude", from: "victime", toward: "instigateur", fear: 15 }] },
      { key: "paiements", label: "Les paiements", weeks: { min: 2, max: 6 }, clues: [{ key: "bourse_deposee", label: "Une bourse déposée toujours au même endroit", on: { place: "temple" }, difficulty: "hard" }] },
      { key: "exigence", label: "L'exigence de trop", weeks: { min: 1, max: 2 } },
    ],
    outcomes: {
      success: [{ kind: "state", role: "victime", state: "ruined" }],
      failure: [{ kind: "state", role: "instigateur", state: "dead" }],
    },
  },
  {
    key: "culte_clandestin",
    label: "Le culte clandestin",
    summary: "Un prêcheur réunit en secret des fidèles autour d'un dieu que la ville tolère mal.",
    weight: 6,
    roles: [
      instigateur("Prêcheur", ["faith"]),
      { key: "fidele", kind: "accomplice", label: "Le premier fidèle", conditions: [{ kind: "relation", types: ["friend_of", "knows", "mentor_of"], to: "instigateur", direction: "any" }] },
      { key: "recrue", kind: "victim", label: "La recrue", playerEligible: true, conditions: [{ kind: "archetype", in: ["journalier", "pilier_de_bar", "pelerin", "vieillard"] }] },
      { key: "pretre", kind: "target", label: "Le clergé établi", optional: true, conditions: [{ kind: "archetype", in: ["pretre"] }] },
    ],
    stages: [
      { key: "cercle", label: "Un cercle se forme", weeks: { min: 2, max: 4 }, clues: [{ key: "symbole_grave", label: "Un symbole gravé sous un banc", on: { place: "temple" }, difficulty: "hard" }] },
      { key: "recrutement", label: "Le recrutement", weeks: { min: 2, max: 4 }, clues: [{ key: "absences", label: "Des absences inexpliquées, toujours la même nuit", on: { role: "recrue" }, difficulty: "easy" }], effects: [{ kind: "regime", aggregate: "cohesion", delta: -4 }] },
      { key: "rite", label: "Le grand rite", weeks: { min: 1, max: 2 } },
    ],
    outcomes: {
      success: [{ kind: "relation", from: "recrue", type: "member_of", to: "instigateur" }, { kind: "regime", aggregate: "cohesion", delta: -8 }],
      failure: [{ kind: "state", role: "instigateur", state: "fled" }],
    },
  },
  {
    key: "disparition",
    label: "La disparition",
    summary: "Quelqu'un a vu ce qu'il ne fallait pas, et on le fait disparaître.",
    roles: [
      instigateur("Celui qui a peur", ["serenity", "comfort"], [{ kind: "archetype", in: ["malfrat", "noble", "marchand_etabli"] }]),
      { key: "disparu", kind: "victim", label: "Le disparu", conditions: [{ kind: "relation", types: ["knows", "works_at", "serves"], to: "instigateur", direction: "any" }] },
      { key: "proche", kind: "ally", label: "Le proche qui s'inquiète", optional: true, playerEligible: true, conditions: [{ kind: "relation", types: ["married_to", "parent_of", "sibling_of", "friend_of", "loves"], to: "disparu", direction: "any" }] },
    ],
    stages: [
      { key: "enlevement", label: "L'enlèvement", weeks: { min: 1, max: 1 }, clues: [{ key: "lutte", label: "Des traces de lutte dans une ruelle", on: { place: "street", of: "disparu" }, difficulty: "medium" }], effects: [{ kind: "state", role: "disparu", state: "missing" }] },
      { key: "silence", label: "Le silence", weeks: { min: 1, max: 3 }, clues: [{ key: "temoin_muet", label: "Un voisin qui détourne les yeux", on: { place: "home", of: "disparu" }, difficulty: "easy" }] },
      { key: "sort", label: "Le sort du disparu", weeks: { min: 1, max: 3 } },
    ],
    outcomes: {
      success: [{ kind: "state", role: "disparu", state: "dead" }],
      failure: [{ kind: "attitude", from: "disparu", toward: "instigateur", fear: 20, affinity: -30 }],
    },
  },
  {
    key: "contrebande",
    label: "La contrebande",
    summary: "Une filière fait passer des marchandises interdites avec la complicité d'un garde.",
    siteConditions: [{ kind: "regime", aggregate: "crime", min: 10 }],
    roles: [
      instigateur("Contrebandier", ["wealth"], [{ kind: "archetype", in: ["malfrat", "marchand_etabli", "marchand_ambulant"] }]),
      { key: "garde", kind: "accomplice", label: "Le garde qui ferme les yeux", conditions: [{ kind: "archetype", in: ["garde"] }] },
      { key: "receleur", kind: "accomplice", label: "Le receleur", optional: true, conditions: [{ kind: "archetype", in: ["personnel_de_lieu", "marchand_etabli"] }] },
    ],
    stages: [
      { key: "filiere", label: "La filière s'installe", weeks: { min: 2, max: 4 }, clues: [{ key: "caisses", label: "Des caisses sans marque déchargées la nuit", on: { place: "market" }, difficulty: "medium" }], effects: [{ kind: "regime", aggregate: "corruption", delta: 3 }] },
      { key: "prospere", label: "Les affaires prospèrent", weeks: { min: 2, max: 6 }, clues: [{ key: "train_de_vie", label: "Un garde qui boit au-dessus de sa solde", on: { role: "garde" }, difficulty: "easy" }], effects: [{ kind: "regime", aggregate: "crime", delta: 4 }] },
      { key: "gros_coup", label: "Le gros chargement", weeks: { min: 1, max: 2 } },
    ],
    outcomes: {
      success: [{ kind: "regime", aggregate: "corruption", delta: 5 }],
      failure: [{ kind: "state", role: "garde", state: "imprisoned" }, { kind: "state", role: "instigateur", state: "fled" }],
    },
  },
  {
    key: "amour_interdit",
    label: "L'amour interdit",
    summary: "Deux personnes s'aiment alors que l'une est promise ou mariée ailleurs.",
    roles: [
      instigateur("L'amoureux", ["love"]),
      { key: "aime", kind: "target", label: "L'être aimé", conditions: [{ kind: "relation", types: ["loves"], to: "instigateur", direction: "in" }] },
      { key: "epoux", kind: "victim", label: "L'époux trompé", conditions: [{ kind: "relation", types: ["married_to", "partner_of"], to: "aime", direction: "any" }] },
    ],
    stages: [
      { key: "rendez_vous", label: "Les rendez-vous", weeks: { min: 2, max: 4 }, clues: [{ key: "billet_doux", label: "Un billet doux glissé dans une manche", on: { role: "aime" }, difficulty: "medium" }] },
      { key: "soupcons", label: "Les soupçons", weeks: { min: 1, max: 3 }, clues: [{ key: "dispute", label: "Une dispute entendue à travers un mur", on: { place: "home", of: "epoux" }, difficulty: "easy" }], effects: [{ kind: "attitude", from: "epoux", toward: "aime", trust: -20 }] },
      { key: "fuite", label: "La fuite ou le drame", weeks: { min: 1, max: 2 } },
    ],
    outcomes: {
      success: [{ kind: "state", role: "aime", state: "fled" }, { kind: "relation", from: "epoux", type: "hates", to: "instigateur" }],
      failure: [{ kind: "relation", from: "epoux", type: "hates", to: "instigateur" }],
    },
  },
  {
    key: "trahison_d_associe",
    label: "La trahison d'un associé",
    summary: "Un associé vide la caisse commune et prépare son départ.",
    roles: [
      instigateur("Associé véreux", ["wealth", "comfort"]),
      { key: "associe", kind: "victim", label: "L'associé trahi", conditions: [{ kind: "relation", types: ["partner_of", "friend_of", "works_at"], to: "instigateur", direction: "any" }] },
    ],
    stages: [
      { key: "comptes", label: "Les comptes maquillés", weeks: { min: 2, max: 4 }, clues: [{ key: "registre", label: "Un registre où deux encres se suivent", on: { place: "work" }, difficulty: "hard" }] },
      { key: "vente", label: "Les biens vendus en douce", weeks: { min: 1, max: 3 }, clues: [{ key: "acheteur", label: "Un acheteur qui parle d'une bonne affaire", on: { place: "tavern" }, difficulty: "easy" }] },
      { key: "depart", label: "Le départ", weeks: { min: 1, max: 1 } },
    ],
    outcomes: {
      success: [{ kind: "state", role: "associe", state: "ruined" }, { kind: "state", role: "instigateur", state: "fled" }],
      failure: [{ kind: "relation", from: "associe", type: "hates", to: "instigateur" }],
    },
  },
  {
    key: "empoisonnement_lent",
    label: "L'empoisonnement lent",
    summary: "Quelqu'un fait verser chaque jour un peu de poison dans le vin d'un puissant.",
    weight: 5,
    roles: [
      instigateur("Empoisonneur", ["conquest", "revenge", "wealth"]),
      { key: "cible", kind: "target", label: "Le puissant", conditions: [{ kind: "archetype", in: ["noble", "marchand_etabli"] }, { kind: "relation", types: ["rival_of", "hates", "parent_of"], to: "instigateur", direction: "any" }] },
      { key: "serviteur", kind: "accomplice", label: "Le serviteur", conditions: [{ kind: "relation", types: ["serves", "works_at"], to: "cible", direction: "out" }] },
    ],
    stages: [
      { key: "premieres_doses", label: "Les premières doses", weeks: { min: 1, max: 3 }, clues: [{ key: "fiole", label: "Une petite fiole vide, sans étiquette", on: { role: "serviteur" }, difficulty: "hard" }] },
      { key: "maladie", label: "Une maladie étrange", weeks: { min: 2, max: 4 }, clues: [{ key: "teint_gris", label: "Un teint gris que le guérisseur ne s'explique pas", on: { role: "cible" }, difficulty: "medium" }] },
      { key: "derniere_dose", label: "La dernière dose", weeks: { min: 1, max: 2 } },
    ],
    outcomes: {
      success: [{ kind: "state", role: "cible", state: "dead" }],
      failure: [{ kind: "state", role: "serviteur", state: "imprisoned" }],
    },
  },
  {
    key: "faux_temoignage",
    label: "Le faux témoignage",
    summary: "Pour se débarrasser d'un gêneur, on l'accuse d'un crime qu'il n'a pas commis.",
    roles: [
      instigateur("Accusateur", ["comfort", "reputation"]),
      { key: "accuse", kind: "victim", label: "L'accusé", playerEligible: true, conditions: [{ kind: "relation", types: ["rival_of", "hates"], to: "instigateur", direction: "any" }] },
      { key: "faux_temoin", kind: "accomplice", label: "Le faux témoin", conditions: [{ kind: "relation", types: ["serves", "friend_of"], to: "instigateur", direction: "out" }] },
    ],
    stages: [
      { key: "mise_en_scene", label: "La mise en scène", weeks: { min: 1, max: 2 }, clues: [{ key: "objet_depose", label: "Un objet volé retrouvé chez l'accusé", on: { place: "home", of: "accuse" }, difficulty: "medium" }] },
      { key: "denonciation", label: "La dénonciation", weeks: { min: 1, max: 1 }, clues: [{ key: "recit_appris", label: "Un témoin qui récite plus qu'il ne raconte", on: { role: "faux_temoin" }, difficulty: "medium" }] },
      { key: "jugement", label: "Le jugement", weeks: { min: 1, max: 3 } },
    ],
    outcomes: {
      success: [{ kind: "state", role: "accuse", state: "imprisoned" }],
      failure: [{ kind: "attitude", from: "accuse", toward: "instigateur", affinity: -30 }],
    },
  },
  {
    key: "vol_d_une_relique",
    label: "Le vol de la relique",
    summary: "Un collectionneur fait voler l'objet sacré d'un temple.",
    roles: [
      instigateur("Commanditaire", ["equipment", "ability"]),
      { key: "gardien", kind: "victim", label: "Le gardien de la relique", conditions: [{ kind: "archetype", in: ["pretre"] }] },
      { key: "voleur", kind: "accomplice", label: "Le voleur", conditions: [{ kind: "archetype", in: ["malfrat", "journalier", "voyageur"] }] },
    ],
    stages: [
      { key: "reperage", label: "Le repérage", weeks: { min: 1, max: 3 }, clues: [{ key: "visiteur_assidu", label: "Un visiteur qui étudie les portes plus que l'autel", on: { place: "temple" }, difficulty: "medium" }] },
      { key: "vol", label: "Le vol", weeks: { min: 1, max: 1 }, clues: [{ key: "serrure_forcee", label: "Une serrure forcée avec soin", on: { place: "temple" }, difficulty: "easy" }], effects: [{ kind: "regime", aggregate: "cohesion", delta: -3 }] },
      { key: "livraison", label: "La livraison", weeks: { min: 1, max: 2 }, clues: [{ key: "voleur_riche", label: "Un voleur soudain riche", on: { role: "voleur" }, difficulty: "easy" }] },
    ],
    outcomes: {
      success: [{ kind: "attitude", from: "gardien", toward: "instigateur", trust: -10 }],
      failure: [{ kind: "state", role: "voleur", state: "imprisoned" }],
    },
  },
  {
    key: "espionnage",
    label: "L'espion",
    summary: "Quelqu'un renseigne une puissance étrangère sur les affaires de la ville.",
    roles: [
      instigateur("Espion", ["knowledge", "wealth"], [{ kind: "archetype", in: ["voyageur", "messager", "marchand_ambulant", "personnel_de_lieu"] }]),
      { key: "source", kind: "victim", label: "La source naïve", conditions: [{ kind: "archetype", in: ["noble", "garde", "marchand_etabli"] }, { kind: "relation", types: ["knows", "friend_of", "loves"], to: "instigateur", direction: "any" }] },
      { key: "contact", kind: "accomplice", label: "Le contact d'ailleurs", optional: true, conditions: [{ kind: "other_site", as: "instigateur" }] },
    ],
    stages: [
      { key: "approche", label: "L'approche", weeks: { min: 2, max: 4 }, clues: [{ key: "questions", label: "Des questions trop précises sur les gardes", on: { place: "tavern" }, difficulty: "medium" }] },
      { key: "renseignements", label: "Les renseignements", weeks: { min: 2, max: 6 }, clues: [{ key: "message_code", label: "Un message chiffré dans une doublure", on: { role: "instigateur" }, difficulty: "hard" }] },
      { key: "envoi", label: "Le grand envoi", weeks: { min: 1, max: 2 } },
    ],
    outcomes: {
      success: [{ kind: "regime", aggregate: "stability", delta: -5 }],
      failure: [{ kind: "state", role: "instigateur", state: "imprisoned" }],
    },
  },
  {
    key: "mariage_arrange",
    label: "Le mariage arrangé",
    summary: "Un parent marie de force son enfant pour une alliance, malgré un autre amour.",
    roles: [
      instigateur("Parent", ["duty", "wealth", "reputation"]),
      { key: "enfant", kind: "victim", label: "L'enfant promis", conditions: [{ kind: "relation", types: ["parent_of"], to: "instigateur", direction: "in" }] },
      { key: "aime", kind: "ally", label: "L'amour contrarié", optional: true, playerEligible: true, conditions: [{ kind: "relation", types: ["loves"], to: "enfant", direction: "any" }] },
    ],
    stages: [
      { key: "accord", label: "L'accord entre familles", weeks: { min: 1, max: 3 }, clues: [{ key: "contrat", label: "Un contrat de dot discuté à voix basse", on: { role: "instigateur" }, difficulty: "medium" }] },
      { key: "fiancailles", label: "Les fiançailles", weeks: { min: 2, max: 4 }, clues: [{ key: "larmes", label: "Des yeux rougis à la fontaine", on: { role: "enfant" }, difficulty: "easy" }], effects: [{ kind: "attitude", from: "enfant", toward: "instigateur", affinity: -15 }] },
      { key: "noces", label: "Les noces", weeks: { min: 1, max: 2 } },
    ],
    outcomes: {
      success: [{ kind: "attitude", from: "enfant", toward: "instigateur", affinity: -20 }],
      failure: [{ kind: "state", role: "enfant", state: "fled" }],
    },
  },
  {
    key: "protection_d_un_proche",
    label: "Protéger un proche",
    summary: "Quelqu'un menace un proche, et une personne cherche de l'aide pour le protéger.",
    roles: [
      instigateur("Protecteur", ["protection", "love", "duty"]),
      { key: "protege", kind: "ally", label: "Le proche menacé", conditions: [{ kind: "relation", types: ["parent_of", "sibling_of", "married_to", "friend_of", "loves"], to: "instigateur", direction: "any" }] },
      { key: "menace", kind: "target", label: "La menace", conditions: [{ kind: "relation", types: ["hates", "rival_of"], to: "protege", direction: "out" }] },
    ],
    stages: [
      { key: "inquietude", label: "Les premières inquiétudes", weeks: { min: 1, max: 2 }, clues: [{ key: "demande_aide", label: "Une personne qui cherche quelqu'un d'armé et de discret", on: { role: "instigateur" }, difficulty: "easy" }] },
      { key: "menaces", label: "Les menaces se précisent", weeks: { min: 1, max: 3 }, clues: [{ key: "avertissement", label: "Un avertissement cloué sur une porte", on: { place: "home", of: "protege" }, difficulty: "easy" }], effects: [{ kind: "attitude", from: "protege", toward: "menace", fear: 15 }] },
      { key: "attaque", label: "L'attaque", weeks: { min: 1, max: 2 } },
    ],
    outcomes: {
      success: [{ kind: "attitude", from: "protege", toward: "instigateur", trust: 20, affinity: 15 }],
      failure: [{ kind: "state", role: "protege", state: "dead" }],
    },
  },
  {
    key: "disciple_ambitieux",
    label: "Le disciple ambitieux",
    summary: "Un disciple veut la place, le savoir ou le pouvoir de son maître.",
    roles: [
      instigateur("Disciple", ["ability", "reputation", "knowledge"]),
      { key: "maitre", kind: "target", label: "Le maître", conditions: [{ kind: "relation", types: ["mentor_of"], to: "instigateur", direction: "out" }] },
    ],
    stages: [
      { key: "secrets", label: "On vole les secrets du maître", weeks: { min: 2, max: 4 }, clues: [{ key: "notes_copiees", label: "Des notes recopiées d'une écriture maladroite", on: { role: "instigateur" }, difficulty: "medium" }] },
      { key: "discredit", label: "On discrédite le maître", weeks: { min: 1, max: 3 }, clues: [{ key: "erreur_publique", label: "Une erreur publique du maître, trop opportune", on: { place: "market" }, difficulty: "medium" }], effects: [{ kind: "attitude", from: "maitre", toward: "instigateur", trust: -15 }] },
      { key: "succession", label: "La succession", weeks: { min: 1, max: 2 } },
    ],
    outcomes: {
      success: [{ kind: "state", role: "maitre", state: "ruined" }],
      failure: [{ kind: "relation", from: "maitre", type: "hates", to: "instigateur" }],
    },
  },
  {
    key: "extorsion_du_quartier",
    label: "Le racket",
    summary: "Une bande fait payer les boutiques du quartier pour leur « protection ».",
    siteConditions: [{ kind: "regime", aggregate: "crime", min: 15 }],
    roles: [
      instigateur("Chef de bande", ["wealth", "conquest"], [{ kind: "archetype", in: ["malfrat"] }]),
      { key: "commercant", kind: "victim", label: "Le commerçant qui refuse", playerEligible: false, conditions: [{ kind: "archetype", in: ["marchand_etabli", "artisan", "personnel_de_lieu"] }] },
      { key: "sbire", kind: "accomplice", label: "Le sbire", optional: true, conditions: [{ kind: "relation", types: ["serves", "member_of"], to: "instigateur", direction: "out" }] },
    ],
    stages: [
      { key: "visite", label: "La visite", weeks: { min: 1, max: 2 }, clues: [{ key: "vitrine", label: "Une vitrine brisée qu'on ne fait pas réparer", on: { place: "market" }, difficulty: "easy" }], effects: [{ kind: "regime", aggregate: "crime", delta: 3 }] },
      { key: "exemple", label: "On fait un exemple", weeks: { min: 1, max: 3 }, clues: [{ key: "bras_casse", label: "Un commerçant au bras en écharpe qui ne dit rien", on: { role: "commercant" }, difficulty: "easy" }], effects: [{ kind: "attitude", from: "commercant", toward: "instigateur", fear: 20 }] },
      { key: "mainmise", label: "La mainmise", weeks: { min: 2, max: 4 } },
    ],
    outcomes: {
      success: [{ kind: "regime", aggregate: "crime", delta: 8 }, { kind: "regime", aggregate: "prosperity", delta: -4 }],
      failure: [{ kind: "state", role: "instigateur", state: "imprisoned" }],
    },
  },
  {
    key: "rumeur_calomnieuse",
    label: "La calomnie",
    summary: "Une rumeur fabriquée de toutes pièces ruine la réputation d'un rival.",
    roles: [
      instigateur("Calomniateur", ["reputation", "revenge"]),
      { key: "cible", kind: "target", label: "La victime de la rumeur", playerEligible: true, conditions: [{ kind: "relation", types: ["rival_of", "hates", "ex_partner_of"], to: "instigateur", direction: "any" }] },
      { key: "colporteur", kind: "accomplice", label: "Le colporteur", optional: true, conditions: [{ kind: "archetype", in: ["pilier_de_bar", "marchand_ambulant", "messager", "personnel_de_lieu"] }] },
    ],
    stages: [
      { key: "semer", label: "On sème la rumeur", weeks: { min: 1, max: 2 }, clues: [{ key: "on_dit", label: "Un « on dit » qui revient mot pour mot", on: { place: "tavern" }, difficulty: "easy" }] },
      { key: "enfler", label: "La rumeur enfle", weeks: { min: 1, max: 3 }, clues: [{ key: "source", label: "Le colporteur qui se contredit sur sa source", on: { role: "colporteur" }, difficulty: "medium" }], effects: [{ kind: "regime", aggregate: "cohesion", delta: -2 }] },
      { key: "disgrace", label: "La disgrâce", weeks: { min: 1, max: 2 } },
    ],
    outcomes: {
      success: [{ kind: "state", role: "cible", state: "ruined" }],
      failure: [{ kind: "attitude", from: "cible", toward: "instigateur", affinity: -25 }],
    },
  },
];

/** Les gabarits, validés au chargement : une erreur de saisie casse les tests, pas une partie. */
export const INTRIGUE_TEMPLATES: readonly IntrigueTemplate[] = RAW.map((t) => zIntrigueTemplate.parse(t));
