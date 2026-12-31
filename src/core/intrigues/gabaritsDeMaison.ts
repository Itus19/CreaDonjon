import { zIntrigueTemplate, type IntrigueTemplate, type IntrigueTemplateInput } from "./template";

/**
 * V4-239 — Les gabarits de maison (specs/intrigues.md §18.3, ADR 0184) :
 * successions, tutelles, alliances, mariages, enfants cachés, déshérités,
 * otages ; V4-387 : l'enfant qu'on ne rend pas, qui a donné et revient, le
 * rang d'un enfant venu autrement ; V4-329 : la part refusée, là où la maison ne va pas à un seul.
 *
 * Un gabarit de maison ne se tire jamais au sort (liste à part, comme les
 * gabarits de suite) : un fait l'ouvre (`opensOn`), et `declencheursDeMaison`
 * (`querelles.ts`) pose ses rôles de famille. Les conditions `kin`, `house` et
 * `age` disent quand même ce que chaque rôle demande : elles valent pour les
 * rôles non posés, et servent à vérifier un gabarit dans un vivier.
 *
 * Choix assumés dans les « ou » de la spec : aucune issue ne tue. L'héritier
 * sous tutelle et le chef renversé sont dépossédés, pas tués ; la mort vient
 * ensuite d'une vengeance, avec ses freins (§18.2). Une issue qui change qui
 * mène la maison n'écrit pas la succession : elle se relit de l'intrigue
 * (`regneDe`), et celle d'un État viendra par les faits qui pèsent (V4-220).
 *
 * Les libellés sont provisoires, comme ceux de la banque : l'IA les habille à
 * la naissance (V3.2-111).
 */

const PROCHES = ["friend_of", "serves", "loves", "partner_of", "married_to", "mentor_of"] as const;

const RAW: IntrigueTemplateInput[] = [
  {
    key: "succession_disputee",
    label: "La succession disputée",
    summary: "Le chef d'une maison est mort, et deux de ses héritiers veulent sa place.",
    opensOn: ["death"],
    roles: [
      { key: "pretendant", kind: "instigator", label: "La personne qui conteste l'aînesse", conditions: [{ kind: "age", adult: true }] },
      { key: "rival", kind: "target", label: "L'aîné·e, qui tient la place", playerEligible: true, conditions: [{ kind: "kin", degrees: ["sibling"], to: "pretendant" }, { kind: "house", same: true, as: "pretendant" }, { kind: "age", adult: true }] },
      { key: "soutien_pretendant", kind: "accomplice", label: "Le soutien du prétendant", optional: true, playerEligible: true, conditions: [{ kind: "relation", types: [...PROCHES], to: "pretendant", direction: "any" }] },
      { key: "soutien_rival", kind: "ally", label: "Le soutien de l'aîné·e", optional: true, playerEligible: true, conditions: [{ kind: "relation", types: [...PROCHES], to: "rival", direction: "any" }] },
    ],
    stages: [
      { key: "soutiens", label: "Les soutiens se comptent", weeks: { min: 1, max: 4 }, clues: [{ key: "tablee", label: "Une tablée qui se tait quand on entre, puis reprend à voix basse", on: { place: "tavern" }, difficulty: "easy" }] },
      { key: "testament", label: "On cherche le testament", weeks: { min: 2, max: 5 }, clues: [{ key: "notaire", label: "Des coffres ouverts et des papiers remués dans la maison en deuil", on: { place: "home", of: "rival" }, difficulty: "medium" }] },
      { key: "epreuve", label: "L'épreuve de force", weeks: { min: 1, max: 3 }, clues: [{ key: "gens_armes", label: "Des gens en livrée postés devant une porte, qui n'y étaient pas hier", on: { place: "street", of: "pretendant" }, difficulty: "easy" }] },
    ],
    outcomes: {
      success: [
        { kind: "wrong", wrong: "dispossession", victim: "rival", author: "pretendant", gravity: "marquant" },
        { kind: "attitude", from: "rival", toward: "pretendant", affinity: -25, trust: -20 },
        { kind: "regime", aggregate: "legitimacy", delta: -3 },
      ],
      failure: [
        { kind: "wrong", wrong: "dispossession", victim: "pretendant", author: "rival", gravity: "marquant" },
        { kind: "attitude", from: "pretendant", toward: "rival", affinity: -25, trust: -20 },
      ],
    },
  },
  {
    key: "part_refusee",
    label: "La part refusée",
    summary: "Quelqu'un de la maison réclame ce qui lui revient, et qui la tient ne veut rien lâcher.",
    opensOn: ["death"],
    roles: [
      { key: "demandeur", kind: "instigator", label: "La personne qui réclame sa part", conditions: [{ kind: "age", adult: true }] },
      { key: "tenant", kind: "target", label: "La personne qui tient la maison", playerEligible: true, conditions: [{ kind: "house", same: true, as: "demandeur" }, { kind: "age", adult: true }] },
      { key: "arbitre", kind: "ally", label: "La personne qu'on prend à témoin", optional: true, playerEligible: true, conditions: [{ kind: "relation", types: [...PROCHES], to: "tenant", direction: "any" }] },
    ],
    stages: [
      { key: "demande", label: "La demande", weeks: { min: 1, max: 4 }, clues: [{ key: "eclats", label: "Des éclats de voix derrière une porte, puis un compte de champs et de coffres", on: { place: "home", of: "tenant" }, difficulty: "easy" }] },
      { key: "compte", label: "On compte ce qu'il y a", weeks: { min: 2, max: 6 }, clues: [{ key: "bornes", label: "Des bornes neuves au milieu d'un champ, et la terre encore fraîche autour", on: { place: "market" }, difficulty: "medium" }] },
      { key: "partage", label: "Le partage ou la rupture", weeks: { min: 1, max: 3 }, clues: [{ key: "charrette", label: "Une charrette chargée de meubles qui attend, sans qu'on sache où elle va", on: { place: "street", of: "demandeur" }, difficulty: "easy" }] },
    ],
    outcomes: {
      success: [
        { kind: "attitude", from: "tenant", toward: "demandeur", affinity: -15, trust: -10 },
      ],
      failure: [
        { kind: "wrong", wrong: "dispossession", victim: "demandeur", author: "tenant", gravity: "marquant" },
        { kind: "attitude", from: "demandeur", toward: "tenant", affinity: -25, trust: -20 },
      ],
    },
  },
  {
    key: "tutelle_d_un_heritier",
    label: "La tutelle",
    summary: "L'héritier d'une maison est trop jeune ; quelqu'un gère ses biens, et y prend goût.",
    opensOn: ["death"],
    roles: [
      { key: "tuteur", kind: "instigator", label: "La personne qui tient la tutelle", conditions: [{ kind: "age", adult: true }] },
      { key: "heritier", kind: "victim", label: "L'enfant qui doit hériter", conditions: [{ kind: "house", same: true, as: "tuteur" }, { kind: "age", max: 17 }] },
      { key: "parent_ecarte", kind: "ally", label: "Le parent tenu à l'écart", optional: true, conditions: [{ kind: "kin", degrees: ["parent"], to: "heritier" }, { kind: "age", adult: true }] },
    ],
    stages: [
      { key: "prise", label: "La tutelle est prise", weeks: { min: 2, max: 6 }, clues: [{ key: "sceau", label: "Un sceau de famille qui a changé de main", on: { place: "work", of: "tuteur" }, difficulty: "medium" }] },
      { key: "gestion", label: "Les biens sont gérés", weeks: { min: 6, max: 20 }, clues: [{ key: "ventes", label: "Des terres vendues sans bruit, au nom d'un enfant", on: { place: "market" }, difficulty: "medium" }] },
      { key: "majorite", label: "La majorité approche", weeks: { min: 4, max: 12 }, clues: [{ key: "enfant_garde", label: "Un enfant qu'on ne laisse plus sortir seul", on: { place: "home", of: "tuteur" }, difficulty: "easy" }] },
    ],
    outcomes: {
      success: [
        { kind: "wrong", wrong: "dispossession", victim: "heritier", author: "tuteur", gravity: "marquant" },
        { kind: "attitude", from: "heritier", toward: "tuteur", trust: -30, affinity: -15 },
      ],
      failure: [{ kind: "wrong", wrong: "dishonor", victim: "tuteur", author: "parent_ecarte" }],
    },
  },
  {
    key: "alliance_rompue",
    label: "L'alliance rompue",
    summary: "Une maison ne tient plus la parole donnée à une autre, et le fait savoir.",
    opensOn: ["ruin", "defeat", "wrong"],
    roles: [
      { key: "chef", kind: "instigator", label: "Le chef de la maison qui rompt", conditions: [{ kind: "age", adult: true }] },
      { key: "lese", kind: "target", label: "Le chef de la maison lésée", playerEligible: true, conditions: [{ kind: "house", same: false, as: "chef" }, { kind: "age", adult: true }] },
      { key: "promis", kind: "victim", label: "La personne mariée pour sceller l'alliance", optional: true, conditions: [{ kind: "house", same: true, as: "lese" }, { kind: "age", adult: true }] },
    ],
    stages: [
      { key: "froideurs", label: "Les froideurs", weeks: { min: 2, max: 4 }, clues: [{ key: "place_vide", label: "Une place laissée vide à la table des alliés", on: { place: "tavern" }, difficulty: "easy" }] },
      { key: "nouvel_accord", label: "Un nouvel accord se cherche", weeks: { min: 2, max: 6 }, clues: [{ key: "messager", label: "Un messager qui repart sans avoir dit pour qui il venait", on: { place: "home", of: "chef" }, difficulty: "medium" }] },
      { key: "rupture", label: "La rupture publique", weeks: { min: 1, max: 2 }, clues: [{ key: "presents", label: "Des présents de noces rendus, posés sur le seuil", on: { place: "street", of: "chef" }, difficulty: "easy" }] },
    ],
    outcomes: {
      success: [
        { kind: "wrong", wrong: "broken_oath", victim: "lese", author: "chef", gravity: "marquant" },
        { kind: "attitude", from: "lese", toward: "chef", trust: -30, affinity: -15 },
        { kind: "attitude", from: "promis", toward: "chef", affinity: -20 },
      ],
      failure: [{ kind: "attitude", from: "lese", toward: "chef", trust: -10 }],
    },
  },
  {
    key: "mariage_qui_deplait",
    label: "Le mariage qui déplaît",
    summary: "Deux maisons se promettent l'une à l'autre ; une troisième comptait sur cette union.",
    opensOn: ["coming_of_age"],
    roles: [
      { key: "tiers", kind: "instigator", label: "Le chef de la maison écartée", conditions: [{ kind: "age", adult: true }] },
      { key: "promis", kind: "target", label: "L'une des deux personnes fiancées", conditions: [{ kind: "house", same: false, as: "tiers" }, { kind: "age", adult: true }] },
      { key: "promise", kind: "victim", label: "L'autre personne fiancée", conditions: [{ kind: "house", same: false, as: "tiers" }, { kind: "house", same: false, as: "promis" }, { kind: "age", adult: true }] },
    ],
    stages: [
      { key: "offre", label: "Une offre concurrente", weeks: { min: 1, max: 3 }, clues: [{ key: "bijou", label: "Un bijou trop cher, renvoyé à qui l'offrait", on: { place: "market" }, difficulty: "easy" }] },
      { key: "calomnie", label: "La calomnie", weeks: { min: 1, max: 4 }, clues: [{ key: "ragot", label: "Un ragot sur les fiancés, le même mot pour mot à trois tables", on: { place: "tavern" }, difficulty: "easy" }] },
      { key: "empechement", label: "L'empêchement", weeks: { min: 1, max: 2 }, clues: [{ key: "lettre", label: "Une lettre anonyme glissée sous une porte", on: { place: "home", of: "promis" }, difficulty: "medium" }] },
    ],
    outcomes: {
      success: [
        { kind: "wrong", wrong: "dishonor", victim: "promis", author: "tiers" },
        { kind: "attitude", from: "promise", toward: "promis", trust: -20 },
      ],
      failure: [
        { kind: "relation", from: "promis", type: "married_to", to: "promise" },
        { kind: "wrong", wrong: "humiliation", victim: "tiers", author: "promis" },
      ],
    },
  },
  {
    key: "enfant_cache_qui_se_revele",
    label: "L'enfant caché",
    summary: "Quelqu'un qu'on ne connaissait pas se dit du sang de la maison, et réclame sa part.",
    opensOn: ["death", "coming_of_age"],
    roles: [
      { key: "enfant", kind: "instigator", label: "L'enfant né hors union", conditions: [{ kind: "age", adult: true }] },
      { key: "heritier", kind: "target", label: "L'héritier en titre", playerEligible: true, conditions: [{ kind: "house", same: false, as: "enfant" }, { kind: "age", adult: true }] },
      { key: "temoin", kind: "witness", label: "Qui se souvient de la naissance", optional: true, conditions: [{ kind: "archetype", in: ["pretre", "vieillard", "personnel_de_lieu", "pilier_de_bar"] }] },
    ],
    stages: [
      { key: "preuve", label: "La preuve est cherchée", weeks: { min: 2, max: 5 }, clues: [{ key: "registre", label: "Un registre des naissances dont une page a été recopiée", on: { place: "temple" }, difficulty: "medium" }] },
      { key: "approche", label: "L'approche", weeks: { min: 1, max: 4 }, clues: [{ key: "ressemblance", label: "Une ressemblance que les plus vieux remarquent, et dont ils se détournent", on: { role: "enfant" }, difficulty: "medium" }] },
      { key: "reclamation", label: "La réclamation", weeks: { min: 1, max: 2 }, clues: [{ key: "eclat", label: "Des éclats de voix derrière la porte d'une maison respectée", on: { place: "home", of: "heritier" }, difficulty: "easy" }] },
    ],
    outcomes: {
      success: [
        { kind: "relation", from: "enfant", type: "half_sibling_of", to: "heritier" },
        { kind: "wrong", wrong: "dispossession", victim: "heritier", author: "enfant", gravity: "marquant" },
        { kind: "attitude", from: "heritier", toward: "enfant", affinity: -20, trust: -15 },
      ],
      failure: [{ kind: "wrong", wrong: "dishonor", victim: "enfant", author: "heritier" }],
    },
  },
  {
    key: "desherite_qui_revient",
    label: "Le retour de la branche déshéritée",
    summary: "La maison faiblit ; celui ou celle qu'elle avait écarté revient prendre sa place.",
    opensOn: ["death", "ruin"],
    roles: [
      { key: "desherite", kind: "instigator", label: "La personne déshéritée", conditions: [{ kind: "age", adult: true }] },
      { key: "chef", kind: "target", label: "Le chef de la maison", playerEligible: true, conditions: [{ kind: "house", same: true, as: "desherite" }, { kind: "age", adult: true }] },
      { key: "allie", kind: "accomplice", label: "L'appui venu du dehors", optional: true, playerEligible: true, conditions: [{ kind: "archetype", in: ["malfrat", "garde", "messager", "marchand_ambulant", "voyageur"] }] },
    ],
    stages: [
      { key: "retour", label: "Le retour en ville", weeks: { min: 1, max: 3 }, clues: [{ key: "revenant", label: "Un visage que les anciens domestiques croyaient ne plus revoir", on: { place: "tavern" }, difficulty: "easy" }] },
      { key: "fidelites", label: "Les fidélités se retournent", weeks: { min: 2, max: 6 }, clues: [{ key: "bourse", label: "Une bourse pleine dans la main d'un domestique mal payé", on: { place: "home", of: "chef" }, difficulty: "medium" }] },
      { key: "coup", label: "Le coup", weeks: { min: 1, max: 2 }, clues: [{ key: "serrure", label: "Une serrure changée, et un vieux serviteur du mauvais côté de la porte", on: { place: "street", of: "chef" }, difficulty: "easy" }] },
    ],
    outcomes: {
      success: [
        { kind: "wrong", wrong: "dispossession", victim: "chef", author: "desherite", gravity: "marquant" },
        { kind: "attitude", from: "chef", toward: "desherite", affinity: -25, fear: 10 },
      ],
      failure: [{ kind: "state", role: "desherite", state: "imprisoned" }],
    },
  },
  {
    key: "otage_ou_pupille",
    label: "L'otage de la paix",
    summary: "Depuis la dernière guerre, une maison garde l'enfant d'une autre, et refuse de le rendre.",
    opensOn: ["war"],
    roles: [
      { key: "garde", kind: "instigator", label: "Le chef de la maison qui garde", conditions: [{ kind: "age", adult: true }] },
      { key: "origine", kind: "target", label: "Le chef de la maison d'origine", conditions: [{ kind: "house", same: false, as: "garde" }, { kind: "age", adult: true }] },
      { key: "pupille", kind: "victim", label: "La personne gardée", conditions: [{ kind: "house", same: true, as: "origine" }, { kind: "age", min: 8, max: 40 }] },
    ],
    stages: [
      { key: "garde_durcie", label: "La garde se durcit", weeks: { min: 2, max: 6 }, clues: [{ key: "escorte", label: "Une escorte de deux gardes pour une simple promenade", on: { place: "street", of: "garde" }, difficulty: "easy" }] },
      { key: "message", label: "Un message passe", weeks: { min: 1, max: 4 }, clues: [{ key: "ruban", label: "Un ruban aux couleurs d'une maison lointaine, noué à une grille", on: { place: "market" }, difficulty: "medium" }] },
      { key: "echange", label: "La fuite ou l'échange", weeks: { min: 1, max: 3 }, clues: [{ key: "chevaux", label: "Deux chevaux sellés avant l'aube, et personne pour dire à qui", on: { place: "home", of: "garde" }, difficulty: "medium" }] },
    ],
    outcomes: {
      success: [
        { kind: "wrong", wrong: "abduction", victim: "pupille", author: "garde", gravity: "marquant" },
        { kind: "attitude", from: "origine", toward: "garde", affinity: -25, trust: -20 },
      ],
      failure: [{ kind: "wrong", wrong: "broken_oath", victim: "garde", author: "origine" }],
    },
  },
  {
    key: "enfant_garde",
    label: "L'enfant qu'on ne rend pas",
    summary: "Une personne a porté un enfant pour d'autres ; il est né, et elle veut le garder.",
    opensOn: ["birth"],
    roles: [
      { key: "porteuse", kind: "instigator", label: "La personne qui a porté l'enfant", conditions: [{ kind: "age", adult: true }] },
      { key: "parent", kind: "target", label: "La personne à qui l'enfant était promis", playerEligible: true, conditions: [{ kind: "age", adult: true }] },
      { key: "proche", kind: "ally", label: "Quelqu'un de la maison qui s'en mêle", optional: true, conditions: [{ kind: "kin", degrees: ["sibling", "parent", "spouse"], to: "parent" }, { kind: "age", adult: true }] },
    ],
    stages: [
      { key: "delai", label: "On demande encore quelques jours", weeks: { min: 1, max: 3 }, clues: [{ key: "volets", label: "Des volets fermés en plein jour, et une berceuse derrière", on: { place: "home", of: "porteuse" }, difficulty: "easy" }] },
      { key: "refus", label: "Le refus", weeks: { min: 1, max: 4 }, clues: [{ key: "nourrice", label: "Une nourrice qu'on a renvoyée sans dire pourquoi", on: { place: "market" }, difficulty: "medium" }] },
      { key: "depart", label: "L'accord, ou le départ", weeks: { min: 1, max: 2 }, clues: [{ key: "ballots", label: "Deux ballots prêts près d'une porte, dont un tout petit", on: { place: "street", of: "porteuse" }, difficulty: "medium" }] },
    ],
    outcomes: {
      success: [
        { kind: "wrong", wrong: "broken_oath", victim: "parent", author: "porteuse", gravity: "marquant" },
        { kind: "attitude", from: "parent", toward: "porteuse", affinity: -25, trust: -30 },
      ],
      failure: [{ kind: "attitude", from: "porteuse", toward: "parent", affinity: -20, trust: -10 }],
    },
  },
  {
    key: "donneur_revient",
    label: "Le retour de qui a donné",
    summary: "Vingt ans après avoir aidé une maison à avoir un enfant, quelqu'un revient et demande à être reconnu.",
    opensOn: ["coming_of_age"],
    roles: [
      { key: "donneur", kind: "instigator", label: "La personne qui a donné", conditions: [{ kind: "age", min: 38 }] },
      { key: "parent", kind: "target", label: "La personne qui a élevé l'enfant", playerEligible: true, conditions: [{ kind: "age", adult: true }] },
      { key: "enfant", kind: "witness", label: "L'enfant devenu adulte", optional: true, conditions: [{ kind: "kin", degrees: ["child"], to: "parent" }, { kind: "age", adult: true }] },
    ],
    stages: [
      { key: "approche", label: "Des questions discrètes", weeks: { min: 2, max: 5 }, clues: [{ key: "questions", label: "Quelqu'un demande partout l'âge exact d'une personne de vingt ans", on: { place: "tavern" }, difficulty: "easy" }] },
      { key: "rencontre", label: "La rencontre", weeks: { min: 1, max: 4 }, clues: [{ key: "ressemblance", label: "Deux profils semblables, de part et d'autre d'un étal", on: { place: "market" }, difficulty: "medium" }] },
      { key: "demande", label: "La demande", weeks: { min: 1, max: 3 }, clues: [{ key: "lettre", label: "Une lettre relue trop souvent, aux plis usés", on: { place: "home", of: "parent" }, difficulty: "medium" }] },
    ],
    outcomes: {
      success: [{ kind: "attitude", from: "parent", toward: "donneur", affinity: -15, trust: -10 }],
      failure: [{ kind: "wrong", wrong: "dishonor", victim: "donneur", author: "parent" }],
    },
  },
  {
    key: "rang_conteste",
    label: "Le rang contesté",
    summary: "L'enfant de la maison y est venu par une autre voie ; à la mort du chef, un proche lui refuse sa place.",
    opensOn: ["death"],
    roles: [
      { key: "contestataire", kind: "instigator", label: "Le proche qui conteste", conditions: [{ kind: "age", adult: true }] },
      { key: "enfant", kind: "target", label: "L'enfant de la maison", playerEligible: true, conditions: [{ kind: "house", same: true, as: "contestataire" }, { kind: "age", adult: true }] },
      { key: "temoin", kind: "witness", label: "Qui se souvient de l'accord", optional: true, conditions: [{ kind: "archetype", in: ["pretre", "vieillard", "personnel_de_lieu"] }] },
    ],
    stages: [
      { key: "murmure", label: "On murmure", weeks: { min: 1, max: 4 }, clues: [{ key: "mots", label: "Un mot sur la naissance de quelqu'un, dit assez haut pour être entendu", on: { place: "temple" }, difficulty: "easy" }] },
      { key: "preuve", label: "On cherche l'accord d'autrefois", weeks: { min: 2, max: 5 }, clues: [{ key: "contrat", label: "Un vieil accord sorti d'un coffre, et recopié en hâte", on: { place: "home", of: "enfant" }, difficulty: "medium" }] },
      { key: "jugement", label: "La maison choisit", weeks: { min: 1, max: 3 }, clues: [{ key: "conseil", label: "Une tablée de famille où une chaise reste vide", on: { place: "home", of: "contestataire" }, difficulty: "easy" }] },
    ],
    outcomes: {
      success: [
        { kind: "wrong", wrong: "dispossession", victim: "enfant", author: "contestataire", gravity: "marquant" },
        { kind: "attitude", from: "enfant", toward: "contestataire", affinity: -25, trust: -20 },
      ],
      failure: [{ kind: "attitude", from: "contestataire", toward: "enfant", affinity: -15, trust: -10 }],
    },
  },
];

/** Les gabarits de maison, validés au chargement. */
export const HOUSE_TEMPLATES: readonly IntrigueTemplate[] = RAW.map((t) => zIntrigueTemplate.parse(t));
