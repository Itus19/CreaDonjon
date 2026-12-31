/**
 * V4-24 — Les tables et les tournures des petites quêtes que le moteur tire,
 * et les lexiques fermés qui les font naître. Épicène ; aucun nom de personne :
 * ils viennent du monde.
 */

/** « Tu as du travail ? » : la phrase demande une tâche. Sans accents ni majuscules. */
export const DEMANDER_DU_TRAVAIL_FR = [
  "du travail",
  "un travail",
  "quelque travail",
  "du boulot",
  "un boulot",
  "un petit boulot",
  "de l'ouvrage",
  "une tache a me confier",
  "une quete a me confier",
  "une mission a me confier",
  "besoin d'un coup de main",
  "besoin d'aide",
  "besoin de bras",
  "besoin de mes services",
  "offre mes services",
  "propose mes services",
  "propose mon aide",
  "me rendre utile",
  "puis-je aider",
  "je peux aider",
  "quelque chose a faire pour toi",
  "quelque chose a faire pour vous",
] as const;

/** « Je cherche du travail » se dit ; « j'ai trouvé du travail », « je n'ai pas besoin d'aide » ne demandent rien. */
export const PAS_UNE_DEMANDE_FR = ["pas besoin d'aide", "j'ai besoin d'aide", "j'ai besoin d'un coup de main", "j'ai deja du travail", "j'ai du travail", "j'ai trouve du travail"] as const;

/** Les verbes qui lisent une annonce, et ce qui la porte. */
export const LIRE_FR = ["lis", "lire", "regarde", "regarder", "consulte", "consulter", "examine", "examiner", "parcours", "parcourir", "etudie", "etudier", "jette un oeil", "jeter un oeil", "cherche", "chercher", "decroche", "decrocher", "choisis", "choisir"] as const;
export const PANNEAU_FR = [
  "panneau d'affichage",
  "panneau d'annonces",
  "panneau des annonces",
  "tableau d'affichage",
  "tableau d'annonces",
  "tableau des annonces",
  "tableau de quetes",
  "tableau des quetes",
  "tableau de la guilde",
  "les annonces",
  "les affiches",
  "l'affiche",
  "une annonce",
  "l'annonce",
  "avis de recherche",
  "les avis",
  "les primes",
  "l'avis placarde",
] as const;

/** Ce qu'on peut avoir à faire dire à quelqu'un. */
export const MESSAGES_FR = [
  "la livraison attendue est prête",
  "la dette est effacée",
  "la réunion est repoussée de trois jours",
  "la réponse est oui",
  "la réponse est non",
  "le prix a changé",
  "il faut passer prendre des nouvelles",
  "la réparation est finie",
] as const;

/** Pourquoi aller voir un lieu. */
export const RAISONS_DU_LIEU_FR = [
  "personne n'en a de nouvelles depuis des jours",
  "on y aurait vu de la lumière la nuit",
  "des bruits y inquiètent le voisinage",
  "une livraison devait y arriver",
  "un vieil objet y aurait été oublié",
] as const;

/**
 * Des choses ordinaires, que vend n'importe quelle échoppe : `mot` se retrouve
 * dans le nom de l'objet du sac (« Corde », « Corde de chanvre »).
 */
export const COMMISSIONS_FR = [
  { mot: "corde", un: "une corde" },
  { mot: "torche", un: "une torche" },
  { mot: "savon", un: "du savon" },
  { mot: "couverture", un: "une couverture" },
  { mot: "seau", un: "un seau" },
  { mot: "panier", un: "un panier" },
  { mot: "parchemin", un: "du parchemin" },
  { mot: "pelle", un: "une pelle" },
] as const;

/** « Une rousse au regard vif » au milieu d'une phrase : l'article perd sa majuscule. */
export const nomEnPhrase = (nom: string): string => nom.replace(/^(?:Une?|Les?|La|L['’])(?![\p{L}])/u, (a) => a.toLowerCase());

export const TITRES_FR = {
  message: (vers: string) => `Un message pour ${vers}`,
  lieu: (lieu: string) => `Des nouvelles : ${lieu}`,
  commission: (un: string, vers: string) => `Trouver ${un} pour ${vers}`,
};

export const ETAPES_FR = {
  porter: (vers: string, message: string) => `Dire à ${vers} : « ${message} »`,
  revenir: (vers: string) => `Revenir en parler à ${vers}`,
  aller: (lieu: string, raison: string) => `Aller voir sur place (${lieu}) : ${raison}`,
  trouver: (un: string) => `Trouver ${un}`,
  remettre: (un: string, vers: string) => `Donner ${un} à ${vers}`,
};

export const FAITS_DE_QUETE_FR = {
  /** Aucune somme : le moteur la garde secrète, à négocier. */
  offre: (donneur: string, titre: string, etapes: readonly string[]) =>
    `${donneur} confie une tâche au personnage, « ${titre} » : ${etapes.join(" ; ")}. La carte de la quête attend la réponse : le personnage n'a encore rien accepté, et aucune somme n'est dite.`,
  annonce: (titre: string, etapes: readonly string[]) => `Le personnage lit une annonce, « ${titre} » : ${etapes.join(" ; ")}. La carte de la quête attend la réponse : rien n'est encore accepté.`,
  rienAConfier: (qui: string) => `${qui} n'a pas de tâche à confier au personnage aujourd'hui.`,
  refuseDeConfier: (qui: string) => `${qui} ne veut rien confier au personnage.`,
  resteAFinir: (qui: string, titre: string) => `${qui} rappelle au personnage la tâche déjà acceptée, « ${titre} » : elle est à finir d'abord.`,
  dejaProposee: (titre: string) => `La quête « ${titre} » attend toujours une réponse du personnage.`,
  pasDePanneau: "Il n'y a pas de panneau d'annonces ici.",
  rienDeNeuf: "Aucune annonce nouvelle au panneau aujourd'hui.",
};
