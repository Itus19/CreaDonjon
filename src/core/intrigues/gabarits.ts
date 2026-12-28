import type { Motive } from "../psyche/motives";
import { zIntrigueTemplate, type IntrigueTemplate, type IntrigueTemplateInput, type RoleCondition } from "./template";

/**
 * V3.2-110 — La banque des gabarits de départ (specs/intrigues.md §4, ADR 0127).
 *
 * Quarante intrigues d'une ville médiévale-fantastique (vingt au départ,
 * seize ajoutées par V4-241 : meurtres, adultère, imposture, incendie… ; deux
 * par V4-221 : la besogne d'une personne dans le besoin, l'appel de la bande ;
 * une par V4-39 : la mainmise ; une par V4-49 : le secret d'un amour), deux
 * au moins par motif. Ce sont des données de jeu, comme les archétypes de vie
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
      failure: [{ kind: "release", role: "disparu" }, { kind: "attitude", from: "disparu", toward: "instigateur", fear: 20, affinity: -30 }],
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
  // ——— V4-241 : les seize gabarits du §18.3 ———
  {
    key: "meurtre_premedite",
    label: "Le meurtre prémédité",
    summary: "Quelqu'un gêne, ou est haï depuis trop longtemps, et sa mort se prépare avec soin.",
    weight: 7,
    roles: [
      instigateur("Qui prépare le meurtre", ["revenge", "wealth", "conquest"]),
      { key: "cible", kind: "target", label: "La personne à abattre", conditions: [{ kind: "relation", types: ["hates", "rival_of", "ex_partner_of"], to: "instigateur", direction: "any" }] },
      { key: "complice", kind: "accomplice", label: "La main qui fournit", optional: true, conditions: [{ kind: "archetype", in: ["malfrat", "marchand_ambulant", "journalier"] }] },
      { key: "temoin", kind: "witness", label: "Qui a vu sans comprendre", optional: true, playerEligible: true, conditions: [{ kind: "archetype", in: ["personnel_de_lieu", "pilier_de_bar", "journalier", "vieillard"] }] },
    ],
    stages: [
      { key: "reperage", label: "Le repérage", weeks: { min: 1, max: 3 }, clues: [{ key: "pas_comptes", label: "Quelqu'un qui compte ses pas d'une porte à l'autre", on: { place: "street", of: "cible" }, difficulty: "medium" }] },
      { key: "arme", label: "L'arme ou le poison", weeks: { min: 1, max: 2 }, clues: [{ key: "achat_discret", label: "Un achat payé trop cher pour qu'on l'oublie", on: { place: "market" }, difficulty: "medium" }, { key: "main_genee", label: "Une main qui se referme sur une bourse trop lourde", on: { role: "complice" }, difficulty: "hard" }] },
      { key: "alibi", label: "L'alibi", weeks: { min: 1, max: 1 }, clues: [{ key: "soiree_annoncee", label: "Une soirée annoncée à toute la salle, plusieurs jours d'avance", on: { place: "tavern" }, difficulty: "easy" }] },
      { key: "meurtre", label: "Le meurtre", weeks: { min: 1, max: 1 }, clues: [{ key: "porte_entrouverte", label: "Une porte qu'on a laissée sans verrou", on: { place: "home", of: "cible" }, difficulty: "medium" }] },
    ],
    outcomes: {
      success: [{ kind: "state", role: "cible", state: "dead" }, { kind: "regime", aggregate: "stability", delta: -3 }],
      failure: [{ kind: "state", role: "instigateur", state: "imprisoned" }],
    },
  },
  {
    key: "meurtre_de_colere",
    label: "Le meurtre de colère",
    summary: "Une querelle de trop, une personne qui ne sait pas se retenir, et un coup qu'on ne reprend pas.",
    weight: 6,
    roles: [
      // Tous les motifs : c'est le tempérament qui tue, pas une raison.
      { key: "instigateur", kind: "instigator", label: "Qui ne se retient plus", conditions: [{ kind: "pole", key: "impulse_prudence", min: 41 }] },
      { key: "cible", kind: "target", label: "La personne de trop", conditions: [{ kind: "relation", types: ["hates", "rival_of"], to: "instigateur", direction: "any" }] },
      { key: "temoin", kind: "witness", label: "Qui a entendu la menace", playerEligible: true, conditions: [{ kind: "archetype", in: ["personnel_de_lieu", "pilier_de_bar", "journalier", "vieillard"] }] },
    ],
    stages: [
      { key: "querelle", label: "La querelle", weeks: { min: 1, max: 2 }, clues: [{ key: "table_renversee", label: "Une table renversée, et deux noms qu'on ne prononce plus ensemble", on: { place: "tavern" }, difficulty: "easy" }], effects: [{ kind: "attitude", from: "cible", toward: "instigateur", affinity: -10, fear: 10 }] },
      { key: "menace", label: "La menace publique", weeks: { min: 1, max: 2 }, clues: [{ key: "mots_de_trop", label: "Des mots qu'on ne retire pas, répétés à voix basse", on: { role: "temoin" }, difficulty: "easy" }], effects: [{ kind: "attitude", from: "cible", toward: "instigateur", fear: 15 }] },
      { key: "coup", label: "Le coup", weeks: { min: 1, max: 1 }, clues: [{ key: "attente", label: "Quelqu'un qui attend dehors, sans manteau, depuis longtemps", on: { place: "street", of: "cible" }, difficulty: "easy" }] },
    ],
    outcomes: {
      success: [{ kind: "state", role: "cible", state: "dead" }, { kind: "regime", aggregate: "stability", delta: -2 }],
      failure: [{ kind: "wrong", wrong: "humiliation", victim: "instigateur", author: "cible" }, { kind: "attitude", from: "cible", toward: "instigateur", respect: -20 }],
    },
  },
  {
    key: "adultere_decouvert",
    label: "L'adultère découvert",
    summary: "Une personne mariée en aime une autre, et son foyer est sur le point de l'apprendre.",
    roles: [
      instigateur("Qui mène deux vies", ["love"]),
      { key: "conjoint", kind: "victim", label: "La personne trompée", conditions: [{ kind: "relation", types: ["married_to", "partner_of"], to: "instigateur", direction: "any" }] },
      { key: "amant", kind: "target", label: "L'autre amour", conditions: [{ kind: "relation", types: ["loves"], to: "instigateur", direction: "any" }, { kind: "no_relation", types: ["married_to"], to: "instigateur" }] },
      { key: "temoin", kind: "witness", label: "Qui les a vus", optional: true, playerEligible: true, conditions: [{ kind: "archetype", in: ["personnel_de_lieu", "journalier", "vieillard", "pilier_de_bar", "messager"] }] },
    ],
    stages: [
      { key: "rendez_vous", label: "Les rendez-vous", weeks: { min: 2, max: 4 }, clues: [{ key: "detour", label: "Un détour de chaque soir, toujours par la même ruelle", on: { place: "street", of: "amant" }, difficulty: "medium" }] },
      { key: "lettre", label: "La lettre trouvée", weeks: { min: 1, max: 3 }, clues: [{ key: "lettre_pliee", label: "Une lettre pliée petit, au fond d'un coffre qui ferme mal", on: { place: "home", of: "conjoint" }, difficulty: "medium" }], effects: [{ kind: "attitude", from: "conjoint", toward: "instigateur", trust: -20 }] },
      { key: "eclat", label: "L'éclat", weeks: { min: 1, max: 2 }, clues: [{ key: "mots_du_temoin", label: "Un sourire entendu, quand le couple traverse la place", on: { role: "temoin" }, difficulty: "easy" }] },
    ],
    outcomes: {
      success: [{ kind: "wrong", wrong: "dishonor", victim: "conjoint", author: "instigateur" }, { kind: "wrong", wrong: "abandonment", victim: "conjoint", author: "instigateur" }, { kind: "attitude", from: "conjoint", toward: "instigateur", affinity: -30 }],
      failure: [{ kind: "attitude", from: "conjoint", toward: "instigateur", trust: -10 }],
    },
  },
  {
    key: "usurpation_d_identite",
    label: "L'usurpation d'identité",
    summary: "Quelqu'un se fait passer pour une personne absente, et profite de ce qu'on lui doit.",
    roles: [
      instigateur("L'imposture", ["wealth", "comfort", "serenity"]),
      { key: "imite", kind: "victim", label: "La personne dont on prend le nom", conditions: [{ kind: "absent", in: ["dead", "missing", "fled", "away"] }] },
      { key: "dupe", kind: "target", label: "Qui croit la reconnaître", conditions: [{ kind: "relation", types: ["knows", "friend_of", "partner_of", "parent_of", "sibling_of", "married_to", "serves", "loves"], to: "imite", direction: "any" }] },
    ],
    stages: [
      { key: "arrivee", label: "L'arrivée", weeks: { min: 1, max: 3 }, clues: [{ key: "recit_flou", label: "Des souvenirs de voyage qui changent d'un soir à l'autre", on: { place: "tavern" }, difficulty: "medium" }] },
      { key: "papiers", label: "Les papiers", weeks: { min: 1, max: 3 }, clues: [{ key: "sceau_refait", label: "Un sceau regravé, trop net pour son âge", on: { place: "work", of: "instigateur" }, difficulty: "hard" }], effects: [{ kind: "attitude", from: "dupe", toward: "instigateur", trust: 10 }] },
      { key: "engagement", label: "La dupe s'engage", weeks: { min: 1, max: 2 }, clues: [{ key: "confiance", label: "Une signature donnée sans avoir relu", on: { role: "dupe" }, difficulty: "easy" }] },
    ],
    outcomes: {
      success: [{ kind: "wrong", wrong: "theft", victim: "dupe", author: "instigateur" }, { kind: "state", role: "instigateur", state: "fled" }],
      failure: [{ kind: "state", role: "instigateur", state: "imprisoned" }],
    },
  },
  {
    key: "faux_heritier",
    label: "Le faux héritage",
    summary: "Quelqu'un se découvre soudain un droit sur les biens d'une maison riche, preuve à l'appui.",
    roles: [
      instigateur("Qui réclame l'héritage", ["wealth", "conquest"]),
      { key: "maison", kind: "target", label: "La maison visée", conditions: [{ kind: "archetype", in: ["noble", "marchand_etabli"] }, { kind: "no_relation", types: ["parent_of", "sibling_of", "half_sibling_of", "adopted_by", "married_to"], to: "instigateur" }] },
      { key: "complice", kind: "accomplice", label: "Qui certifie la preuve", conditions: [{ kind: "archetype", in: ["pretre", "marchand_etabli", "noble", "messager"] }] },
    ],
    stages: [
      { key: "preuve", label: "La preuve fabriquée", weeks: { min: 2, max: 4 }, clues: [{ key: "registre_gratte", label: "Un registre de naissances gratté, puis réécrit", on: { place: "temple" }, difficulty: "hard" }] },
      { key: "temoin_achete", label: "Le témoignage acheté", weeks: { min: 1, max: 3 }, clues: [{ key: "dette_effacee", label: "Une vieille dette effacée du jour au lendemain", on: { role: "complice" }, difficulty: "medium" }] },
      { key: "reclamation", label: "La réclamation", weeks: { min: 1, max: 2 }, clues: [{ key: "foule_au_seuil", label: "Des curieux devant une riche maison, et un nom qu'on répète", on: { place: "street", of: "maison" }, difficulty: "easy" }] },
    ],
    outcomes: {
      success: [{ kind: "wrong", wrong: "dispossession", victim: "maison", author: "instigateur" }, { kind: "regime", aggregate: "cohesion", delta: -3 }],
      failure: [{ kind: "wrong", wrong: "dishonor", victim: "instigateur", author: "maison" }, { kind: "attitude", from: "maison", toward: "instigateur", affinity: -20 }],
    },
  },
  {
    key: "incendie_criminel",
    label: "L'incendie criminel",
    summary: "On menace, on achète de l'huile, et un bien part en fumée une nuit de vent.",
    roles: [
      instigateur("Qui met le feu", ["revenge", "wealth"]),
      { key: "cible", kind: "target", label: "À qui appartient le bien", conditions: [{ kind: "archetype", in: ["artisan", "marchand_etabli", "noble", "personnel_de_lieu"] }, { kind: "relation", types: ["hates", "rival_of", "partner_of", "ex_partner_of", "knows"], to: "instigateur", direction: "any" }] },
      { key: "complice", kind: "accomplice", label: "La main qui tient la torche", optional: true, conditions: [{ kind: "archetype", in: ["malfrat", "journalier"] }] },
    ],
    stages: [
      { key: "menaces", label: "Les menaces", weeks: { min: 1, max: 3 }, clues: [{ key: "suie_sur_la_porte", label: "Une main de suie plaquée sur une porte", on: { place: "work", of: "cible" }, difficulty: "easy" }], effects: [{ kind: "attitude", from: "cible", toward: "instigateur", fear: 10 }] },
      { key: "huile", label: "L'huile achetée", weeks: { min: 1, max: 2 }, clues: [{ key: "trop_d_huile", label: "Bien trop d'huile pour une seule lampe", on: { place: "market" }, difficulty: "medium" }, { key: "manche_grasse", label: "Une manche qui sent l'huile et ne se lave pas", on: { role: "complice" }, difficulty: "medium" }] },
      { key: "feu", label: "Le feu", weeks: { min: 1, max: 1 }, clues: [{ key: "paille_seche", label: "De la paille sèche entassée contre un mur, après la pluie", on: { place: "street", of: "cible" }, difficulty: "medium" }] },
    ],
    outcomes: {
      success: [{ kind: "state", role: "cible", state: "ruined" }, { kind: "regime", aggregate: "prosperity", delta: -3 }],
      failure: [{ kind: "state", role: "instigateur", state: "imprisoned" }],
    },
  },
  {
    key: "enlevement_contre_rancon",
    label: "L'enlèvement contre rançon",
    summary: "On prend une personne chère à quelqu'un qui peut payer, et on fixe un prix.",
    roles: [
      instigateur("Qui réclame la rançon", ["wealth"]),
      { key: "payeur", kind: "target", label: "Qui doit payer", conditions: [{ kind: "archetype", in: ["noble", "marchand_etabli", "artisan", "pretre"] }] },
      { key: "victime", kind: "victim", label: "La personne enlevée", conditions: [{ kind: "relation", types: ["married_to", "partner_of", "parent_of", "sibling_of", "loves", "friend_of"], to: "payeur", direction: "any" }] },
      { key: "complice", kind: "accomplice", label: "Qui garde la cachette", conditions: [{ kind: "archetype", in: ["malfrat", "journalier", "voyageur"] }] },
    ],
    stages: [
      { key: "surveillance", label: "La surveillance", weeks: { min: 1, max: 3 }, clues: [{ key: "meme_visage", label: "Un même visage, trois jours de suite, au même coin de rue", on: { place: "street", of: "victime" }, difficulty: "medium" }] },
      { key: "enlevement", label: "L'enlèvement", weeks: { min: 1, max: 1 }, clues: [{ key: "chaussure_perdue", label: "Une chaussure seule, au milieu d'une ruelle", on: { place: "street", of: "victime" }, difficulty: "easy" }], effects: [{ kind: "state", role: "victime", state: "missing" }] },
      { key: "lettre", label: "La lettre", weeks: { min: 1, max: 2 }, clues: [{ key: "lettre_de_rancon", label: "Une lettre aux mots découpés, cachée sous une assiette", on: { place: "home", of: "payeur" }, difficulty: "medium" }], effects: [{ kind: "attitude", from: "payeur", toward: "instigateur", fear: 20 }] },
      { key: "echange", label: "L'échange", weeks: { min: 1, max: 1 }, clues: [{ key: "provisions", label: "Des provisions pour deux chez quelqu'un qui vit sans compagnie", on: { role: "complice" }, difficulty: "medium" }] },
    ],
    outcomes: {
      success: [{ kind: "release", role: "victime" }, { kind: "wrong", wrong: "theft", victim: "payeur", author: "instigateur" }, { kind: "regime", aggregate: "stability", delta: -2 }],
      failure: [{ kind: "release", role: "victime" }, { kind: "state", role: "instigateur", state: "imprisoned" }],
    },
  },
  {
    key: "corruption_d_un_juge",
    label: "La justice achetée",
    summary: "Un procès se prépare, et l'une des parties préfère acheter le verdict que le plaider.",
    roles: [
      instigateur("Qui achète le verdict", ["comfort", "wealth", "protection"]),
      { key: "juge", kind: "accomplice", label: "La personne qui juge", conditions: [{ kind: "archetype", in: ["noble", "pretre"] }] },
      { key: "lese", kind: "target", label: "La partie adverse", conditions: [{ kind: "relation", types: ["rival_of", "hates", "knows", "partner_of", "ex_partner_of"], to: "instigateur", direction: "any" }] },
    ],
    stages: [
      { key: "approche", label: "L'approche", weeks: { min: 1, max: 2 }, clues: [{ key: "table_du_fond", label: "Deux personnes qui ne devraient pas se connaître, à la table du fond", on: { place: "tavern" }, difficulty: "medium" }] },
      { key: "don", label: "Le don", weeks: { min: 1, max: 3 }, clues: [{ key: "present_encombrant", label: "Un présent somptueux, que personne ne dit avoir reçu", on: { place: "home", of: "juge" }, difficulty: "medium" }], effects: [{ kind: "regime", aggregate: "corruption", delta: 2 }] },
      { key: "verdict", label: "Le verdict acheté", weeks: { min: 1, max: 2 }, clues: [{ key: "sentence_ecrite", label: "Une sentence déjà rédigée, la veille de l'audience", on: { place: "work", of: "juge" }, difficulty: "hard" }] },
    ],
    outcomes: {
      success: [{ kind: "wrong", wrong: "dispossession", victim: "lese", author: "instigateur" }, { kind: "regime", aggregate: "corruption", delta: 3 }, { kind: "regime", aggregate: "legitimacy", delta: -3 }],
      failure: [{ kind: "wrong", wrong: "dishonor", victim: "juge", author: "instigateur" }, { kind: "regime", aggregate: "corruption", delta: -3 }],
    },
  },
  {
    key: "duel",
    label: "Le duel",
    summary: "Une offense, un défi, un pré à l'aube : l'honneur demande du sang, ou des excuses.",
    roles: [
      instigateur("Qui lance le défi", ["reputation", "revenge", "love"]),
      { key: "adversaire", kind: "target", label: "Qui relève le défi", conditions: [{ kind: "relation", types: ["rival_of", "hates", "ex_partner_of"], to: "instigateur", direction: "any" }] },
      { key: "temoin", kind: "witness", label: "Qui servira de second", playerEligible: true, conditions: [{ kind: "archetype", in: ["garde", "noble", "artisan", "voyageur", "personnel_de_lieu", "joueur"] }] },
    ],
    stages: [
      { key: "offense", label: "L'offense", weeks: { min: 1, max: 2 }, clues: [{ key: "gant_jete", label: "Un gant resté par terre, que personne n'ose ramasser", on: { place: "tavern" }, difficulty: "easy" }], effects: [{ kind: "attitude", from: "adversaire", toward: "instigateur", respect: -10 }] },
      { key: "defi", label: "Le défi", weeks: { min: 1, max: 2 }, clues: [{ key: "second_cherche", label: "Quelqu'un qui cherche un chirurgien pour un matin précis", on: { role: "temoin" }, difficulty: "medium" }] },
      { key: "pre", label: "Le pré", weeks: { min: 1, max: 1 }, clues: [{ key: "lames_affutees", label: "Deux lames de même longueur, affûtées le même soir", on: { place: "work", of: "instigateur" }, difficulty: "medium" }] },
    ],
    outcomes: {
      success: [{ kind: "wrong", wrong: "injury", victim: "adversaire", author: "instigateur", gravity: "marquant" }, { kind: "attitude", from: "adversaire", toward: "instigateur", fear: 10, affinity: -15 }],
      failure: [{ kind: "wrong", wrong: "humiliation", victim: "instigateur", author: "adversaire" }, { kind: "attitude", from: "adversaire", toward: "instigateur", respect: -15 }],
    },
  },
  {
    key: "desertion",
    label: "La désertion",
    summary: "Quelqu'un quitte de nuit le service qu'on lui a fait jurer, et on lance des gens à sa recherche.",
    roles: [
      instigateur("Qui déserte", ["serenity", "love", "protection"]),
      { key: "maitre", kind: "target", label: "Qui tenait le serment", conditions: [{ kind: "relation", types: ["serves", "works_at", "member_of"], to: "instigateur", direction: "in" }] },
      { key: "receleur", kind: "accomplice", label: "Qui offre une cachette", optional: true, playerEligible: true, conditions: [{ kind: "relation", types: ["friend_of", "loves", "sibling_of", "married_to", "parent_of", "knows"], to: "instigateur", direction: "any" }] },
    ],
    stages: [
      { key: "preparatifs", label: "Les préparatifs", weeks: { min: 1, max: 3 }, clues: [{ key: "paquetage", label: "Un paquetage fait et défait, caché derrière les outils", on: { place: "work", of: "instigateur" }, difficulty: "medium" }] },
      { key: "fuite", label: "La fuite", weeks: { min: 1, max: 1 }, clues: [{ key: "lit_froid", label: "Un lit froid, et un uniforme plié dessus", on: { place: "home", of: "instigateur" }, difficulty: "easy" }], effects: [{ kind: "attitude", from: "maitre", toward: "instigateur", trust: -30 }] },
      { key: "traque", label: "La traque", weeks: { min: 1, max: 3 }, clues: [{ key: "pain_en_plus", label: "Un pain de plus chaque matin, chez quelqu'un qui ne reçoit pas", on: { role: "receleur" }, difficulty: "medium" }, { key: "prime", label: "Une prime promise à voix haute, au comptoir", on: { place: "tavern" }, difficulty: "easy" }] },
    ],
    outcomes: {
      success: [{ kind: "wrong", wrong: "broken_oath", victim: "maitre", author: "instigateur" }, { kind: "state", role: "instigateur", state: "fled" }],
      failure: [{ kind: "state", role: "instigateur", state: "imprisoned" }, { kind: "regime", aggregate: "grip", delta: 2 }],
    },
  },
  {
    key: "pacte_avec_une_puissance",
    label: "Le pacte",
    summary: "Quelqu'un a promis une vie à une puissance qui tient toujours ses comptes.",
    weight: 6,
    roles: [
      instigateur("Qui a signé", ["ability", "faith", "conquest"]),
      { key: "victime", kind: "victim", label: "La vie promise", conditions: [{ kind: "relation", types: ["knows", "friend_of", "serves", "works_at", "mentor_of", "loves"], to: "instigateur", direction: "any" }] },
      { key: "temoin", kind: "witness", label: "Qui a reconnu les signes", playerEligible: true, conditions: [{ kind: "archetype", in: ["pretre", "pelerin", "vieillard", "journalier", "personnel_de_lieu"] }] },
    ],
    stages: [
      { key: "signes", label: "Les signes", weeks: { min: 2, max: 4 }, clues: [{ key: "cierges_noirs", label: "Des cierges éteints tous ensemble, sans courant d'air", on: { place: "temple" }, difficulty: "medium" }, { key: "bete_muette", label: "Une maison dont les bêtes n'approchent plus", on: { place: "home", of: "instigateur" }, difficulty: "easy" }] },
      { key: "prix", label: "Le prix demandé", weeks: { min: 1, max: 3 }, clues: [{ key: "priere_a_l_envers", label: "Une prière qu'on connaît, récitée à l'envers", on: { role: "temoin" }, difficulty: "hard" }], effects: [{ kind: "regime", aggregate: "cohesion", delta: -3 }] },
      { key: "paiement", label: "Le paiement", weeks: { min: 1, max: 2 }, clues: [{ key: "cercle_de_cendre", label: "Un cercle de cendre balayé à la hâte", on: { place: "street", of: "victime" }, difficulty: "medium" }] },
    ],
    outcomes: {
      success: [{ kind: "state", role: "victime", state: "missing" }, { kind: "regime", aggregate: "stability", delta: -3 }],
      failure: [{ kind: "wrong", wrong: "dishonor", victim: "instigateur", author: "temoin" }],
    },
  },
  {
    key: "detournement_d_un_bien_commun",
    label: "La caisse commune",
    summary: "Le grain, l'aumône ou la caisse du métier s'en va par petites poignées, et le compte ne tombe plus juste.",
    roles: [
      instigateur("Qui se sert dans la caisse", ["wealth", "comfort", "equipment"]),
      { key: "gardien", kind: "target", label: "Qui répond du bien commun", conditions: [{ kind: "archetype", in: ["pretre", "marchand_etabli", "noble", "garde", "artisan"] }, { kind: "relation", types: ["knows", "serves", "works_at", "friend_of", "partner_of", "member_of"], to: "instigateur", direction: "any" }] },
      { key: "complice", kind: "accomplice", label: "Qui revend", optional: true, conditions: [{ kind: "archetype", in: ["marchand_ambulant", "malfrat", "journalier", "marchand_etabli"] }] },
    ],
    stages: [
      { key: "comptes", label: "Les comptes faussés", weeks: { min: 2, max: 4 }, clues: [{ key: "colonne_refaite", label: "Une colonne de chiffres refaite d'une autre main", on: { place: "work", of: "gardien" }, difficulty: "hard" }] },
      { key: "manque", label: "Le manque constaté", weeks: { min: 1, max: 3 }, clues: [{ key: "sacs_marques", label: "Des sacs marqués du sceau commun, vendus à l'étal", on: { place: "market" }, difficulty: "medium" }], effects: [{ kind: "regime", aggregate: "prosperity", delta: -2 }] },
      { key: "accusation", label: "L'accusation", weeks: { min: 1, max: 2 }, clues: [{ key: "regards", label: "Un silence quand le gardien du bien entre quelque part", on: { place: "tavern" }, difficulty: "easy" }], effects: [{ kind: "attitude", from: "gardien", toward: "instigateur", trust: -10 }] },
    ],
    outcomes: {
      success: [{ kind: "wrong", wrong: "theft", victim: "gardien", author: "instigateur" }, { kind: "regime", aggregate: "cohesion", delta: -4 }],
      failure: [{ kind: "state", role: "instigateur", state: "imprisoned" }, { kind: "regime", aggregate: "cohesion", delta: 2 }],
    },
  },
  {
    key: "lynchage",
    label: "Le lynchage",
    summary: "Une rumeur désigne une personne, et la rue décide de ne pas attendre de juge.",
    weight: 5,
    hard: "durs",
    roles: [
      instigateur("Qui mène la foule", ["revenge", "duty", "reputation"]),
      { key: "accuse", kind: "target", label: "La personne désignée", conditions: [{ kind: "relation", types: ["knows", "hates", "rival_of", "ex_partner_of"], to: "instigateur", direction: "any" }] },
      { key: "premiere_voix", kind: "accomplice", label: "La première voix à crier", optional: true, conditions: [{ kind: "archetype", in: ["pilier_de_bar", "journalier", "artisan", "personnel_de_lieu", "joueur"] }] },
      { key: "temoin", kind: "witness", label: "Qui voudrait arrêter cela", playerEligible: true, conditions: [{ kind: "archetype", in: ["pretre", "garde", "vieillard", "personnel_de_lieu", "journalier"] }] },
    ],
    stages: [
      { key: "rumeur", label: "La rumeur", weeks: { min: 1, max: 2 }, clues: [{ key: "meme_histoire", label: "La même accusation, un peu plus grave à chaque table", on: { place: "tavern" }, difficulty: "easy" }] },
      { key: "attroupement", label: "L'attroupement", weeks: { min: 1, max: 1 }, clues: [{ key: "volets_clos", label: "Des volets clos en plein jour, et des gens qui attendent devant", on: { place: "street", of: "accuse" }, difficulty: "easy" }], effects: [{ kind: "regime", aggregate: "stability", delta: -4 }, { kind: "attitude", from: "accuse", toward: "instigateur", fear: 30 }] },
      { key: "foule", label: "La foule", weeks: { min: 1, max: 1 }, clues: [{ key: "appel_a_l_aide", label: "Quelqu'un qui cherche la garde et ne la trouve pas", on: { role: "temoin" }, difficulty: "easy" }] },
    ],
    outcomes: {
      success: [{ kind: "state", role: "accuse", state: "dead" }, { kind: "regime", aggregate: "legitimacy", delta: -5 }],
      failure: [{ kind: "wrong", wrong: "humiliation", victim: "instigateur", author: "accuse" }, { kind: "regime", aggregate: "legitimacy", delta: 3 }],
    },
  },
  {
    key: "evasion_d_un_prisonnier",
    label: "L'évasion",
    summary: "Quelqu'un est derrière les barreaux, et une personne qui l'aime ne compte pas l'y laisser.",
    weight: 30,
    roles: [
      instigateur("Qui prépare l'évasion", ["love", "protection", "duty"]),
      { key: "prisonnier", kind: "ally", label: "La personne emprisonnée", conditions: [{ kind: "absent", in: ["imprisoned"] }, { kind: "relation", types: ["loves", "married_to", "partner_of", "parent_of", "sibling_of", "half_sibling_of", "friend_of", "serves", "mentor_of"], to: "instigateur", direction: "any" }] },
      { key: "geolier", kind: "victim", label: "Qui garde les clés", conditions: [{ kind: "archetype", in: ["garde"] }] },
      { key: "complice", kind: "accomplice", label: "Qui attend dehors", optional: true, playerEligible: true, conditions: [{ kind: "archetype", in: ["malfrat", "messager", "voyageur", "marchand_ambulant", "journalier"] }] },
    ],
    stages: [
      { key: "geolier_approche", label: "Le geôlier est approché", weeks: { min: 1, max: 3 }, clues: [{ key: "tournee_offerte", label: "Des tournées offertes à quelqu'un de la garde, soir après soir", on: { place: "tavern" }, difficulty: "easy" }] },
      { key: "cle", label: "La clé", weeks: { min: 1, max: 2 }, clues: [{ key: "cire", label: "Un reste de cire sur un trousseau", on: { place: "work", of: "geolier" }, difficulty: "hard" }], effects: [{ kind: "attitude", from: "geolier", toward: "instigateur", trust: 10 }] },
      { key: "nuit", label: "La nuit", weeks: { min: 1, max: 1 }, clues: [{ key: "charrette", label: "Une charrette attelée au milieu de la nuit", on: { role: "complice" }, difficulty: "medium" }] },
    ],
    outcomes: {
      success: [{ kind: "state", role: "prisonnier", state: "fled" }, { kind: "wrong", wrong: "betrayal", victim: "geolier", author: "instigateur" }, { kind: "regime", aggregate: "grip", delta: -3 }],
      failure: [{ kind: "state", role: "instigateur", state: "imprisoned" }],
    },
  },
  {
    key: "dette_de_sang",
    label: "La dette de sang",
    summary: "Quelqu'un doit la vie à une autre personne, qui vient réclamer son dû : frapper à sa place.",
    weight: 40,
    roles: [
      instigateur("Qui doit la vie", ["duty", "protection"]),
      { key: "creancier", kind: "accomplice", label: "À qui la vie est due", conditions: [{ kind: "relation", types: ["serves", "friend_of", "knows"], to: "instigateur", direction: "in" }] },
      { key: "cible", kind: "target", label: "La personne à frapper", conditions: [{ kind: "wronged", bearer: "creancier" }] },
    ],
    stages: [
      { key: "rappel", label: "Le rappel de la dette", weeks: { min: 1, max: 2 }, clues: [{ key: "objet_rendu", label: "Un vieil objet rendu sans un mot, et qui fait pâlir", on: { place: "home", of: "instigateur" }, difficulty: "medium" }] },
      { key: "service", label: "Le service demandé", weeks: { min: 1, max: 3 }, clues: [{ key: "nuits_blanches", label: "Une personne d'ordinaire paisible, qui ne dort plus", on: { role: "instigateur" }, difficulty: "easy" }] },
      { key: "acte", label: "L'acte", weeks: { min: 1, max: 2 }, clues: [{ key: "ombre", label: "Une ombre qui hésite, puis s'en retourne, sous une fenêtre", on: { place: "street", of: "cible" }, difficulty: "medium" }] },
    ],
    outcomes: {
      success: [{ kind: "wrong", wrong: "injury", victim: "cible", author: "instigateur", gravity: "marquant" }, { kind: "attitude", from: "creancier", toward: "instigateur", trust: 20 }],
      failure: [{ kind: "wrong", wrong: "broken_oath", victim: "creancier", author: "instigateur" }, { kind: "attitude", from: "creancier", toward: "instigateur", trust: -30 }],
    },
  },
  {
    key: "temoin_genant",
    label: "Le témoin gênant",
    summary: "Quelqu'un en sait trop sur une faute ancienne, et la personne fautive veut dormir tranquille.",
    weight: 40,
    roles: [
      instigateur("Qui veut le silence", ["serenity", "comfort"]),
      { key: "temoin", kind: "victim", label: "Qui en sait trop", conditions: [{ kind: "knows_wrong_of", author: "instigateur" }] },
      { key: "complice", kind: "accomplice", label: "Qui se charge du message", optional: true, conditions: [{ kind: "archetype", in: ["malfrat", "journalier"] }] },
    ],
    stages: [
      { key: "argent", label: "L'argent offert", weeks: { min: 1, max: 3 }, clues: [{ key: "bourse_refusee", label: "Une bourse poussée sur la table, puis repoussée", on: { place: "tavern" }, difficulty: "medium" }] },
      { key: "menace", label: "La menace", weeks: { min: 1, max: 2 }, clues: [{ key: "verrou_neuf", label: "Trois verrous neufs sur une porte qui n'en avait pas", on: { place: "home", of: "temoin" }, difficulty: "easy" }], effects: [{ kind: "attitude", from: "temoin", toward: "instigateur", fear: 20 }] },
      { key: "silence", label: "Le silence imposé", weeks: { min: 1, max: 2 }, clues: [{ key: "trajet_change", label: "Quelqu'un qui ne prend plus jamais deux fois le même chemin", on: { role: "temoin" }, difficulty: "easy" }] },
    ],
    outcomes: {
      success: [{ kind: "state", role: "temoin", state: "missing" }],
      failure: [{ kind: "reveal", witness: "temoin", author: "instigateur" }, { kind: "attitude", from: "temoin", toward: "instigateur", affinity: -20 }],
    },
  },
  {
    // V4-221 : le manque fait la main-d'œuvre ; l'instigateur ne risque rien lui-même.
    key: "besogne_du_manque",
    label: "La besogne du manque",
    summary: "Quelqu'un fait voler à sa place une personne qui n'a plus rien à perdre.",
    roles: [
      instigateur("Qui paie la besogne", ["wealth", "equipment"]),
      { key: "demuni", kind: "accomplice", label: "Qui n'a plus rien à perdre", conditions: [{ kind: "in_need" }, { kind: "age", adult: true }] },
      { key: "vole", kind: "victim", label: "Qui sera volé", conditions: [{ kind: "archetype", in: ["marchand_etabli", "noble", "pretre", "artisan"] }] },
    ],
    stages: [
      { key: "offre", label: "L'offre", weeks: { min: 1, max: 2 }, clues: [{ key: "repas_paye", label: "Un repas payé à quelqu'un qui n'en prend jamais", on: { place: "tavern" }, difficulty: "medium" }] },
      { key: "besogne", label: "La besogne", weeks: { min: 1, max: 2 }, clues: [{ key: "guet_maladroit", label: "Quelqu'un qui guette une porte, mal à l'aise et mal habillé pour l'heure", on: { role: "demuni" }, difficulty: "easy" }], effects: [{ kind: "attitude", from: "demuni", toward: "instigateur", fear: 10 }] },
      { key: "silence", label: "Le prix du silence", weeks: { min: 1, max: 2 }, clues: [{ key: "dette_effacee", label: "Une ardoise effacée d'un coup, sans explication", on: { place: "home", of: "demuni" }, difficulty: "medium" }] },
    ],
    outcomes: {
      success: [{ kind: "attitude", from: "demuni", toward: "instigateur", trust: -15, fear: 15 }, { kind: "regime", aggregate: "crime", delta: 3 }],
      failure: [{ kind: "state", role: "demuni", state: "imprisoned" }],
    },
  },
  {
    // V4-221 et V4-216 : la bande qui tient la route recrute parmi celles et ceux que la ville laisse tomber.
    key: "l_appel_de_la_bande",
    label: "L'appel de la bande",
    summary: "Une bande des environs recrute en ville, auprès d'une personne à qui il ne reste rien.",
    roles: [
      instigateur("Qui recrute pour la bande", ["wealth", "conquest", "equipment", "comfort"], [{ kind: "archetype", in: ["malfrat", "pilier_de_bar", "joueur", "mercenaire", "marchand_ambulant"] }]),
      { key: "tente", kind: "target", label: "Qui pense à partir", conditions: [{ kind: "tempted_by_band" }, { kind: "age", adult: true }] },
      { key: "proche", kind: "witness", label: "Qui voudrait l'en empêcher", optional: true, conditions: [{ kind: "relation", types: ["friend_of", "sibling_of", "parent_of", "married_to", "partner_of"], to: "tente", direction: "any" }] },
    ],
    stages: [
      { key: "tournee", label: "La tournée offerte", weeks: { min: 1, max: 2 }, clues: [{ key: "verre_paye", label: "Quelqu'un qui paie à boire et demande qui, ici, n'a plus d'ouvrage", on: { place: "tavern" }, difficulty: "easy" }] },
      { key: "promesse", label: "La promesse", weeks: { min: 1, max: 2 }, clues: [{ key: "couteau_neuf", label: "Un couteau neuf à une ceinture qui n'avait plus de quoi payer le pain", on: { role: "tente" }, difficulty: "medium" }], effects: [{ kind: "attitude", from: "tente", toward: "instigateur", trust: 10 }] },
      { key: "depart", label: "La nuit du départ", weeks: { min: 1, max: 1 }, clues: [{ key: "sac_pret", label: "Un sac fait, caché derrière la porte", on: { place: "home", of: "tente" }, difficulty: "medium" }] },
    ],
    outcomes: {
      success: [{ kind: "state", role: "tente", state: "fled" }, { kind: "regime", aggregate: "crime", delta: 3 }],
      failure: [{ kind: "attitude", from: "tente", toward: "instigateur", trust: -20 }, { kind: "regime", aggregate: "cohesion", delta: 2 }],
    },
  },
  {
    // V4-49 : le secret n'existe que là où les usages refusent cet amour ; ailleurs, personne n'aurait rien à vendre.
    key: "secret_d_amour",
    label: "Le secret d'un amour",
    summary: "Quelqu'un a surpris un amour que la ville n'admet pas, et fait payer son silence.",
    roles: [
      instigateur("Qui a tout vu", ["wealth", "conquest", "reputation"]),
      { key: "amour_cache", kind: "victim", label: "Qui aime en secret", conditions: [{ kind: "hidden_love" }, { kind: "age", adult: true }] },
      { key: "confident", kind: "ally", label: "Qui est dans la confidence", optional: true, playerEligible: true, conditions: [{ kind: "relation", types: ["friend_of", "knows", "sibling_of"], to: "amour_cache", direction: "any" }] },
    ],
    stages: [
      { key: "surprise", label: "Le secret surpris", weeks: { min: 1, max: 2 }, clues: [{ key: "gant_oublie", label: "Un gant oublié là où il n'aurait jamais dû être", on: { place: "home", of: "amour_cache" }, difficulty: "medium" }] },
      { key: "silence_paye", label: "Le silence payé", weeks: { min: 2, max: 4 }, clues: [{ key: "bijou_vendu", label: "Un bijou de famille vendu sans raison avouée", on: { role: "amour_cache" }, difficulty: "medium" }], effects: [{ kind: "attitude", from: "amour_cache", toward: "instigateur", fear: 20 }] },
      { key: "eclat", label: "L'éclat", weeks: { min: 1, max: 2 }, clues: [{ key: "bagages_prets", label: "Des bagages prêts derrière une porte", on: { place: "home", of: "amour_cache" }, difficulty: "easy" }] },
    ],
    outcomes: {
      success: [{ kind: "state", role: "amour_cache", state: "fled" }],
      failure: [{ kind: "attitude", from: "amour_cache", toward: "instigateur", affinity: -30, trust: -30 }],
    },
  },
  {
    // V4-39 : deux institutions d'une même ville veulent la même chose, ou le contraire.
    key: "la_mainmise",
    label: "La mainmise",
    summary: "Une institution de la ville veut en faire plier une autre, et commence par une personne.",
    roles: [
      instigateur("Qui parle au nom des siens", ["wealth", "reputation", "duty", "faith"], [{ kind: "institution", in: ["merchant_guild", "temple_order", "military_order", "faith_tribunal"] }]),
      { key: "cible", kind: "target", label: "Qui tient tête pour les autres", conditions: [{ kind: "institution", in: ["town_council", "craft_guilds", "relief_house", "school", "penitents"] }] },
      { key: "temoin", kind: "witness", label: "Qui a vu la main forcée", optional: true, conditions: [{ kind: "archetype", in: ["personnel_de_lieu", "journalier", "artisan"] }] },
    ],
    stages: [
      { key: "visite", label: "La visite", weeks: { min: 1, max: 2 }, clues: [{ key: "sceau_brise", label: "Une lettre au sceau brisé, jetée au feu trop tard", on: { place: "home", of: "cible" }, difficulty: "medium" }] },
      { key: "pression", label: "La pression", weeks: { min: 1, max: 3 }, clues: [{ key: "portes_fermees", label: "Des fournisseurs qui, tous le même jour, n'ont plus rien à vendre à cette personne", on: { role: "cible" }, difficulty: "easy" }], effects: [{ kind: "attitude", from: "cible", toward: "instigateur", fear: 15, affinity: -15 }] },
      { key: "vote", label: "Le jour où l'on compte les voix", weeks: { min: 1, max: 2 }, clues: [{ key: "bourses_egales", label: "Des bourses toutes pareilles, à la ceinture de gens qui ne se connaissent pas", on: { place: "tavern" }, difficulty: "medium" }] },
    ],
    outcomes: {
      success: [{ kind: "attitude", from: "cible", toward: "instigateur", trust: -30, fear: 20 }, { kind: "regime", aggregate: "corruption", delta: 4 }],
      failure: [{ kind: "attitude", from: "instigateur", toward: "cible", affinity: -30 }, { kind: "regime", aggregate: "cohesion", delta: 4 }],
    },
  },
];

/** Les gabarits, validés au chargement : une erreur de saisie casse les tests, pas une partie. */
export const INTRIGUE_TEMPLATES: readonly IntrigueTemplate[] = RAW.map((t) => zIntrigueTemplate.parse(t));
