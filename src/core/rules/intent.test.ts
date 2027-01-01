import { describe, expect, it } from "vitest";
import { interpretIntent, looksLikeQuestion, type IntentCatalog } from "./intent";

/**
 * Catalogue de reference : Bram, une epee longue et une dague equipees,
 * deux competences, un gobelin et un allie presents. Les `terms` sont ce
 * qu'un joueur ECRIT, jamais des identifiants — c'est tout l'objet du
 * module.
 */
const CATALOG: IntentCatalog = {
  actions: [
    { id: "item-epee", kind: "weapon_attack", label: "Épée longue", terms: ["épée longue", "épée"] },
    { id: "item-dague", kind: "weapon_attack", label: "Dague", terms: ["dague"] },
    { id: "investigation", kind: "skill_check", label: "Investigation", terms: ["investigation"], explicitTerms: ["jet d'investigation"] },
    { id: "persuasion", kind: "skill_check", label: "Persuasion", terms: ["persuasion"], explicitTerms: ["jet de persuasion", "test de persuasion"] },
    { id: "dex", kind: "saving_throw", label: "Sauvegarde de Dextérité", terms: ["sauvegarde de dextérité"] },
  ],
  targets: [
    { id: "gob-2", label: "Gobelin 2", terms: ["gobelin 2", "gobelin"] },
    { id: "grelin", label: "Grelin", terms: ["grelin", "le tavernier"] },
  ],
  verbs: [
    { terms: ["frappe", "frapper", "attaque", "attaquer"], kind: "weapon_attack" },
    { terms: ["fouille", "fouiller"], kind: "skill_check", actionId: "investigation" },
    { terms: ["persuade", "persuader"], kind: "skill_check", actionId: "persuasion" },
    { terms: ["esquive", "esquiver"], kind: "saving_throw", actionId: "dex" },
    { terms: ["escalade", "escalader"], kind: "skill_check", actionId: "athletisme" },
  ],
};

describe("l'exemple du ticket, mot pour mot", () => {
  it("lit « je frappe le gobelin avec mon épée » comme une attaque à l'épée sur le gobelin", () => {
    const proposal = interpretIntent("je frappe le gobelin avec mon épée", CATALOG);

    expect(proposal.kind).toBe("mechanical");
    if (proposal.kind !== "mechanical") return;
    expect(proposal.actionKind).toBe("weapon_attack");
    expect(proposal.action.id).toBe("item-epee");
    expect(proposal.target?.id).toBe("gob-2");
    // Ce que l'ecran affiche pour dire ce qu'il a COMPRIS, avant de lancer.
    expect(proposal.matched).toEqual({ verb: "frappe", action: "épée", target: "gobelin" });
  });
});

describe("ce qui est nomme l'emporte sur ce qui est devine", () => {
  it("prend l'arme nommee, pas la premiere du catalogue", () => {
    const proposal = interpretIntent("j'attaque Grelin avec ma dague", CATALOG);
    expect(proposal.kind === "mechanical" && proposal.action.id).toBe("item-dague");
  });

  it("sans arme nommee, prend la premiere du catalogue — jamais au hasard", () => {
    const first = interpretIntent("je frappe le gobelin", CATALOG);
    const second = interpretIntent("je frappe le gobelin", CATALOG);
    expect(first.kind === "mechanical" && first.action.id).toBe("item-epee");
    expect(second).toEqual(first);
  });

  it("choisit la correspondance la plus longue : « épée longue » n'est pas « épée »", () => {
    const proposal = interpretIntent("je frappe avec mon épée longue", CATALOG);
    expect(proposal.kind === "mechanical" && proposal.matched.action).toBe("épée longue");
  });

  it("un verbe qui designe SA competence l'impose", () => {
    const proposal = interpretIntent("je fouille la piece", CATALOG);
    expect(proposal.kind).toBe("mechanical");
    if (proposal.kind !== "mechanical") return;
    expect(proposal.actionKind).toBe("skill_check");
    expect(proposal.action.id).toBe("investigation");
    expect(proposal.target).toBeNull();
  });

  it("une action nommee sans verbe suffit quand elle EST la phrase", () => {
    for (const written of ["persuasion", "  Persuasion ! ", "persuasion ?"]) {
      const proposal = interpretIntent(written, CATALOG);
      expect(proposal.kind === "mechanical" && proposal.action.id).toBe("persuasion");
      expect(proposal.kind === "mechanical" && proposal.matched.verb).toBeNull();
    }
  });

  it("V3.2-21 — sans verbe, un nom d'action au milieu d'une phrase ne lance rien", () => {
    // Le faux jet du 25 novembre : « histoire » dans une phrase sur le coucher
    // lançait un test d'Histoire. Même chose pour une arme qu'on range.
    for (const written of ["je me couche en repensant à la persuasion de ma mère", "je range mon épée et je m'assois", "un peu d'investigation plus tard"]) {
      expect(interpretIntent(written, CATALOG)).toEqual({ kind: "free", text: written, reason: "aucun_verbe_reconnu" });
    }
  });

  it("V3.2-21 — sans verbe, la forme explicite « jet de … » lance le jet, où qu'elle soit", () => {
    const proposal = interpretIntent("je tente un jet de persuasion sur le tavernier", CATALOG);
    expect(proposal.kind === "mechanical" && proposal.action.id).toBe("persuasion");
    expect(proposal.kind === "mechanical" && proposal.matched.action).toBe("jet de persuasion");
    expect(proposal.kind === "mechanical" && proposal.target?.id).toBe("grelin");
    const elide = interpretIntent("je fais un jet d'investigation", CATALOG);
    expect(elide.kind === "mechanical" && elide.action.id).toBe("investigation");
  });

  it("V3.2-21 — avec un verbe, nommer l'action la choisit toujours, même hors forme explicite", () => {
    const proposal = interpretIntent("je frappe le gobelin avec ma dague", CATALOG);
    expect(proposal.kind === "mechanical" && proposal.action.id).toBe("item-dague");
  });

  it("un verbe d'une famille ne va jamais chercher une action d'une autre", () => {
    // « frapper » est une attaque : « investigation » ecrit a cote ne doit
    // pas devenir l'action proposee.
    const proposal = interpretIntent("je frappe, investigation", CATALOG);
    expect(proposal.kind === "mechanical" && proposal.action.id).toBe("item-epee");
  });
});

describe("la casse et les accents ne changent rien", () => {
  it("reconnait EPEE, Épée et epee", () => {
    for (const written of ["EPEE", "Épée", "epee"]) {
      const proposal = interpretIntent(`je frappe le gobelin avec mon ${written}`, CATALOG);
      expect(proposal.kind === "mechanical" && proposal.action.id).toBe("item-epee");
    }
  });
});

describe("les cibles", () => {
  it("reconnait un alias de cible", () => {
    const proposal = interpretIntent("je persuade le tavernier", CATALOG);
    expect(proposal.kind === "mechanical" && proposal.target?.id).toBe("grelin");
  });

  it("prend la cible la plus precise quand deux termes se chevauchent", () => {
    // « gobelin 2 » contient « gobelin » : la plus longue gagne, et elle
    // designe le MEME present ici — le test verifie surtout le texte
    // rapporte, que l'ecran affiche.
    const proposal = interpretIntent("j'attaque le gobelin 2", CATALOG);
    expect(proposal.kind === "mechanical" && proposal.matched.target).toBe("gobelin 2");
  });

  it("laisse la cible vide quand personne n'est nomme — jamais une cible devinee", () => {
    const proposal = interpretIntent("je frappe", CATALOG);
    expect(proposal.kind === "mechanical" && proposal.target).toBeNull();
  });
});

describe("l'action libre est une sortie EXPLICITE, jamais un contournement", () => {
  it("rend une action libre quand rien n'est reconnu, et garde le texte", () => {
    const proposal = interpretIntent("je regarde autour de moi", CATALOG);
    expect(proposal).toEqual({
      kind: "free",
      text: "je regarde autour de moi",
      reason: "aucun_verbe_reconnu",
    });
  });

  it("rend une action libre sur un texte vide", () => {
    expect(interpretIntent("   ", CATALOG).kind).toBe("free");
  });

  it("dit QUELLE action manquait quand le verbe, lui, etait compris", () => {
    // « escalader » designe l'athletisme, absent de ce catalogue (le
    // personnage n'a pas cette competence). Tomber en action libre en
    // SILENCE cacherait la vraie raison a l'ecran.
    const proposal = interpretIntent("j'escalade le mur", CATALOG);
    expect(proposal).toEqual({
      kind: "free",
      text: "j'escalade le mur",
      reason: "aucune_action_disponible",
      wantedKind: "skill_check",
    });
  });

  it("rend une action libre quand la famille reconnue n'a aucune action — pas d'arme equipee", () => {
    const sansArme: IntentCatalog = { ...CATALOG, actions: CATALOG.actions.filter((a) => a.kind !== "weapon_attack") };
    const proposal = interpretIntent("je frappe le gobelin", sansArme);
    expect(proposal.kind).toBe("free");
    if (proposal.kind !== "free") return;
    expect(proposal.reason).toBe("aucune_action_disponible");
    expect(proposal.wantedKind).toBe("weapon_attack");
  });
});

describe("le premier verbe du texte decide", () => {
  it("retient le verbe le plus a gauche, pas le dernier", () => {
    // Deux lectures sont plausibles ; le moteur en choisit une, toujours la
    // meme, et l'ecran laisse corriger. Ce qu'il ne fait jamais : tirer au
    // sort entre les deux.
    const proposal = interpretIntent("je fouille la piece puis je frappe le gobelin", CATALOG);
    expect(proposal.kind === "mechanical" && proposal.action.id).toBe("investigation");
  });
});

describe("V3.2-46 — un verbe sous une hypothèse ne lance rien", () => {
  // Retour de jeu (Mabelle) : « … si je venais à l'attaquer » lançait une
  // attaque. Une hypothèse n'est pas un geste : le verbe qui la suit est
  // ignoré, et la phrase est lue comme si ce verbe n'y était pas.
  const AVEC_HYPOTHESES: IntentCatalog = { ...CATALOG, hypotheticalMarkers: ["si je", "si j", "au cas ou"] };

  it("« si je venais à l'attaquer » ne propose pas d'attaque", () => {
    const proposal = interpretIntent("elle semble prête à se défendre si je venais à l'attaquer ?", AVEC_HYPOTHESES);
    expect(proposal).toMatchObject({ kind: "free", reason: "aucun_verbe_reconnu" });
  });

  it("« si j'attaque » non plus, l'apostrophe comprise", () => {
    expect(interpretIntent("si j'attaque le gobelin, il fuit ?", AVEC_HYPOTHESES).kind).toBe("free");
  });

  it("un verbe hors de l'hypothèse garde sa lecture", () => {
    const proposal = interpretIntent("si je rate, tant pis : je frappe le gobelin", AVEC_HYPOTHESES);
    // « rate » n'est pas un verbe du lexique ; « frappe » est après la fin de la proposition (« : »).
    expect(proposal.kind === "mechanical" && proposal.actionKind).toBe("weapon_attack");
  });

  it("l'hypothèse ne s'étend pas au-delà de la phrase", () => {
    const proposal = interpretIntent("Et si je partais. Je frappe le gobelin", AVEC_HYPOTHESES);
    expect(proposal.kind === "mechanical" && proposal.actionKind).toBe("weapon_attack");
  });

  it("le verbe suivant, hors hypothèse, décide à sa place", () => {
    // La virgule ne clôt pas l'hypothèse (« si je l'attaque, je fouille » reste
    // conditionnel) : seule une fin de proposition le fait.
    const proposal = interpretIntent("si je l'attaque ? Non, je fouille d'abord la pièce", AVEC_HYPOTHESES);
    expect(proposal.kind === "mechanical" && proposal.action.id).toBe("investigation");
  });

  it("sans liste de marqueurs, rien ne change", () => {
    expect(interpretIntent("si je l'attaque", CATALOG).kind).toBe("mechanical");
  });
});

describe("le module ne resout rien", () => {
  it("ne rend aucun nombre : ni jet, ni total, ni degats", () => {
    const proposal = interpretIntent("je frappe le gobelin avec mon épée", CATALOG);
    // Une proposition est une LECTURE de la phrase. Le moindre nombre ici
    // signifierait qu'un de a ete lance hors du serveur de jeu.
    expect(JSON.stringify(proposal)).not.toMatch(/\bd20\b|total|damage|degats/i);
  });
});

describe("looksLikeQuestion — V3-D4, le moteur devine une question", () => {
  const markers = ["est-ce que", "combien", "pourquoi", "où est"];

  it("un point d'interrogation en fin de phrase suffit, quels que soient les marqueurs", () => {
    expect(looksLikeQuestion("je peux monter sur le muret ?", [])).toBe(true);
  });

  describe("V3.2-267 — une question DANS la fiction n'est pas une question au MJ", () => {
    const parole = ["je dis", "je demande", "j'interroge"];

    it("une parole rapportée, même avec « ? », met « Jouer » devant", () => {
      expect(looksLikeQuestion('Je dis : "y a-t-il un responsable ?"', markers, parole)).toBe(false);
      expect(looksLikeQuestion("je demande à Mabelle si le dortoir est libre ?", markers, parole)).toBe(false);
    });

    it("une réplique ouverte par un guillemet est jouée", () => {
      expect(looksLikeQuestion("« Où est le responsable ? »", markers, parole)).toBe(false);
      expect(looksLikeQuestion('"Combien pour la chambre ?"', markers, parole)).toBe(false);
    });

    it("la même phrase adressée au MJ garde « MJ » devant", () => {
      expect(looksLikeQuestion("je demande au MJ si je peux escalader ?", markers, parole)).toBe(true);
    });

    it("une question hors fiction garde « MJ » devant", () => {
      expect(looksLikeQuestion("est-ce que je peux escalader ce mur ?", markers, parole)).toBe(true);
      expect(looksLikeQuestion("que sais-je de cette auberge ?", markers, parole)).toBe(true);
    });
  });

  it("une tournure de la liste en tete de phrase suffit, sans point d'interrogation", () => {
    expect(looksLikeQuestion("combien de PV me reste-t-il", markers)).toBe(true);
    expect(looksLikeQuestion("Est-ce que le gobelin est encore vivant", markers)).toBe(true);
  });

  it("une tournure de la liste au MILIEU de la phrase ne compte pas — seulement en tete", () => {
    expect(looksLikeQuestion("je me demande combien il en reste", markers)).toBe(false);
  });

  it("une phrase ordinaire, sans marqueur ni point d'interrogation, n'est pas une question", () => {
    expect(looksLikeQuestion("je frappe le gobelin avec mon épée", markers)).toBe(false);
  });

  it("un texte vide n'est jamais une question", () => {
    expect(looksLikeQuestion("   ", markers)).toBe(false);
  });
});

/**
 * V3.2-96 — les sorts. Un sort se lit par son NOM, comme une arme ; mais un
 * nom de sort est souvent un mot courant (« Lumière », « Soins »), d'où trois
 * chemins seulement : un verbe d'incantation dans la phrase, une forme
 * explicite (« avec Soins », « le sort Soins »), ou le nom pour toute phrase.
 */
const SPELL_CATALOG: IntentCatalog = {
  ...CATALOG,
  actions: [
    ...CATALOG.actions,
    { id: "medicine", kind: "skill_check", label: "Médecine", terms: ["médecine"] },
    { id: "light", kind: "cast_spell", label: "Lumière", terms: ["lumière"], explicitTerms: ["avec lumière", "sort lumière", "sort de lumière"] },
    { id: "cure-wounds", kind: "cast_spell", label: "Soins", terms: ["soins"], explicitTerms: ["avec soins", "sort soins", "sort de soins"] },
    { id: "fire-bolt", kind: "cast_spell", label: "Trait de feu", terms: ["trait de feu"], explicitTerms: ["avec trait de feu", "sort trait de feu", "sort de trait de feu"] },
  ],
  verbs: [...CATALOG.verbs, { terms: ["soigne", "soigner"], kind: "skill_check", actionId: "medicine" }],
  spellVerbs: ["lance", "lancer", "jette", "jeter", "incante"],
  hypotheticalMarkers: ["si je", "si j"],
};

describe("les sorts (V3.2-96)", () => {
  it("« je lance Lumière sur mon bâton » : le sort, sans cible", () => {
    const proposal = interpretIntent("je lance Lumière sur mon bâton", SPELL_CATALOG);
    expect(proposal.kind === "mechanical" && proposal.actionKind).toBe("cast_spell");
    expect(proposal.kind === "mechanical" && proposal.action.id).toBe("light");
    expect(proposal.kind === "mechanical" && proposal.matched).toEqual({ verb: "lance", action: "Lumière", target: null });
  });

  it("« je soigne Grelin avec Soins » : le sort l'emporte sur le test de Médecine, la cible est gardée", () => {
    const proposal = interpretIntent("je soigne Grelin avec Soins", SPELL_CATALOG);
    expect(proposal.kind === "mechanical" && proposal.action.id).toBe("cure-wounds");
    expect(proposal.kind === "mechanical" && proposal.target?.id).toBe("grelin");
  });

  it("un verbe d'attaque et un sort nommé avec « avec » : le sort", () => {
    const proposal = interpretIntent("j'attaque le gobelin avec Trait de feu", SPELL_CATALOG);
    expect(proposal.kind === "mechanical" && proposal.action.id).toBe("fire-bolt");
    expect(proposal.kind === "mechanical" && proposal.target?.id).toBe("gob-2");
  });

  it("le nom du sort pour toute phrase", () => {
    const proposal = interpretIntent("Trait de feu !", SPELL_CATALOG);
    expect(proposal.kind === "mechanical" && proposal.action.id).toBe("fire-bolt");
  });

  it("un nom de sort pris au milieu d'une phrase ne lance rien", () => {
    expect(interpretIntent("je cherche un peu de lumière", SPELL_CATALOG).kind).toBe("free");
    // Le verbe garde sa lecture ordinaire : soigner sans sort, c'est la Médecine.
    const soigne = interpretIntent("je soigne Grelin", SPELL_CATALOG);
    expect(soigne.kind === "mechanical" && soigne.action.id).toBe("medicine");
  });

  it("un sort que le personnage ne connaît pas est ignoré : rien à lancer", () => {
    expect(interpretIntent("je lance Boule de feu sur le gobelin", SPELL_CATALOG).kind).toBe("free");
  });

  it("« je lance ma dague » n'est pas un sort", () => {
    const proposal = interpretIntent("je lance ma dague", SPELL_CATALOG);
    expect(proposal.kind === "mechanical" && proposal.actionKind === "cast_spell").toBe(false);
  });

  it("sous une hypothèse, le sort ne part pas", () => {
    expect(interpretIntent("si je lance Lumière, la salle s'éclaire ?", SPELL_CATALOG).kind).toBe("free");
  });
});

describe("V5-29 — s'entraîner n'est pas un test", () => {
  const nage = (plus: Partial<IntentCatalog>) => interpretIntent("je nage, je m'entraîne à la nage avec un maître", { actions: [{ id: "athletics", kind: "skill_check", label: "Athlétisme", terms: ["athlétisme"] }], targets: [], verbs: [{ kind: "skill_check", actionId: "athletics", terms: ["nage"] }], ...plus } as IntentCatalog);
  it("là où l'on progresse par la pratique, c'est une journée de travail ; avec des classes, rien ne change", () => {
    expect(nage({}).kind).toBe("mechanical");
    expect(nage({ entrainement: true }).kind).toBe("free");
  });
});

describe("V3.2-97 — un sort désigne tous les présents nommés", () => {
  const AVEC_GOBELINS: IntentCatalog = {
    ...SPELL_CATALOG,
    targets: [
      { id: "gob-1", label: "Gobelin 1", terms: ["gobelin 1", "gobelin", "gobelins"] },
      { id: "gob-2", label: "Gobelin 2", terms: ["gobelin 2", "gobelin", "gobelins"] },
      { id: "grelin", label: "Grelin", terms: ["grelin"] },
    ],
  };

  it("« les gobelins » : les deux, dans l'ordre", () => {
    const p = interpretIntent("je lance Trait de feu sur les gobelins", AVEC_GOBELINS);
    expect(p.kind === "mechanical" && p.targets?.map((t) => t.id)).toEqual(["gob-1", "gob-2"]);
    // La cible principale reste la première, comme pour une attaque.
    expect(p.kind === "mechanical" && p.target?.id).toBe("gob-1");
  });

  it("deux présents nommés l'un après l'autre", () => {
    const p = interpretIntent("je lance Trait de feu sur Grelin et le gobelin 2", AVEC_GOBELINS);
    expect(p.kind === "mechanical" && p.targets?.map((t) => t.id)).toEqual(["grelin", "gob-2"]);
  });
});
