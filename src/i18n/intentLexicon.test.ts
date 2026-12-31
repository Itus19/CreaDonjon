import { describe, expect, it } from "vitest";
import { interpretIntent, type IntentCatalog } from "@/src/core/rules/intent";
import { INTENT_HYPOTHETICAL_MARKERS_FR, INTENT_VERBS_FR, SPELL_CAST_VERBS_FR, spellExplicitTermsFr } from "./fr";

/**
 * V3.2-46 — les phrases réellement jouées, lues par le VRAI lexique français
 * (le test du noyau, lui, utilise un lexique de démonstration).
 */
const CATALOG: IntentCatalog = {
  actions: [
    { id: "item-epee", kind: "weapon_attack", label: "Épée longue", terms: ["épée longue"] },
    { id: "perception", kind: "skill_check", label: "Perception", terms: ["Perception"] },
    { id: "insight", kind: "skill_check", label: "Perspicacité", terms: ["Perspicacité"] },
  ],
  targets: [{ id: "mabelle", label: "Mabelle", terms: ["Mabelle"] }],
  verbs: INTENT_VERBS_FR,
  hypotheticalMarkers: INTENT_HYPOTHETICAL_MARKERS_FR,
};

describe("le lexique français sur des phrases jouées", () => {
  it("jauger quelqu'un avant une attaque hypothétique demande de la Perception, pas une attaque", () => {
    const proposal = interpretIntent("j'essaie de déterminer si Mabelle semble apte à se défendre si je viendrais à l'attaquer", CATALOG);
    expect(proposal.kind === "mechanical" && proposal.action.id).toBe("perception");
    expect(proposal.kind === "mechanical" && proposal.target?.id).toBe("mabelle");
  });

  it("une attaque sous hypothèse seule ne lance rien", () => {
    expect(interpretIntent("et si j'attaque Mabelle ?", CATALOG).kind).toBe("free");
  });

  it("une attaque franche reste une attaque", () => {
    const proposal = interpretIntent("j'attaque Mabelle", CATALOG);
    expect(proposal.kind === "mechanical" && proposal.actionKind).toBe("weapon_attack");
  });
});

describe("V4-359 — tirer un levier n'est pas tirer sur quelqu'un", () => {
  it("un levier, une chaîne, une porte se tirent sans jet ; une flèche reste une attaque", () => {
    for (const p of ["Je tire le levier de la crue, puis celui du séisme", "je tire la chaîne", "je tire sur la porte"]) expect(interpretIntent(p, CATALOG).kind, p).toBe("free");
    for (const p of ["je tire sur Mabelle", "Je tire le levier puis j'attaque Mabelle"]) expect(interpretIntent(p, CATALOG).kind, p).toBe("mechanical");
  });
});

describe("V3.2-84 — cacher sur soi", () => {
  const catalogue: IntentCatalog = {
    ...CATALOG,
    actions: [
      ...CATALOG.actions,
      { id: "stealth", kind: "skill_check", label: "Discrétion", terms: ["Discrétion"] },
      { id: "sleight_of_hand", kind: "skill_check", label: "Escamotage", terms: ["Escamotage"] },
    ],
  };
  const lu = (texte: string) => {
    const p = interpretIntent(texte, catalogue);
    return p.kind === "mechanical" ? p.action.id : null;
  };

  it("mettre un bandage, rabattre sa capuche : un jet de Discrétion", () => {
    expect(lu("je mets un bandage sur mon tatouage")).toBe("stealth");
    expect(lu("je rabats ma capuche sur ma cicatrice")).toBe("stealth");
  });

  it("glisser un objet dans sa botte : un jet d'Escamotage", () => {
    expect(lu("je glisse la dague dans ma botte")).toBe("sleight_of_hand");
  });

  it("glisser sur la glace, mettre son manteau : aucun jet", () => {
    expect(lu("je glisse sur la glace")).toBeNull();
    expect(lu("je mets mon manteau")).toBeNull();
  });
});

describe("V3.2-96 — les sorts, avec le vrai lexique", () => {
  const sort = (id: string, nom: string) => ({ id, kind: "cast_spell" as const, label: nom, terms: [nom], explicitTerms: spellExplicitTermsFr(nom) });
  const AVEC_SORTS: IntentCatalog = {
    ...CATALOG,
    actions: [...CATALOG.actions, { id: "medicine", kind: "skill_check", label: "Médecine", terms: ["Médecine"] }, sort("light", "Lumière"), sort("cure-wounds", "Soins"), sort("ice-knife", "Couteau de glace")],
    spellVerbs: SPELL_CAST_VERBS_FR,
  };
  const lu = (phrase: string) => {
    const p = interpretIntent(phrase, AVEC_SORTS);
    return p.kind === "mechanical" ? p.action.id : null;
  };

  it("les exemples du ticket", () => {
    expect(lu("Je lance Lumière sur mon bâton")).toBe("light");
    expect(lu("je soigne Mabelle avec Soins")).toBe("cure-wounds");
  });

  it("le sort nommé en toutes lettres, apostrophe courbe comprise", () => {
    expect(lu("j’utilise le sort Soins sur Mabelle")).toBe("cure-wounds");
    expect(lu("je jette un couteau de glace sur Mabelle")).toBe("ice-knife");
  });

  it("soigner sans sort reste de la Médecine ; une lumière au milieu d'une phrase ne lance rien", () => {
    expect(lu("je soigne Mabelle")).toBe("medicine");
    expect(lu("je regarde la lumière du soir")).toBe(null);
  });
});

describe("V4-23 — un vol se joue au jet d'Escamotage", () => {
  const catalogue: IntentCatalog = { ...CATALOG, actions: [...CATALOG.actions, { id: "sleight_of_hand", kind: "skill_check", label: "Escamotage", terms: ["Escamotage"] }] };
  const action = (phrase: string) => {
    const p = interpretIntent(phrase, catalogue);
    return p.kind === "mechanical" ? p.action.id : null;
  };

  it("« je lui vole sa bourse », « je dérobe l'anneau de Mabelle »", () => {
    expect(action("je lui vole sa bourse")).toBe("sleight_of_hand");
    expect(action("je vole la bourse de Mabelle")).toBe("sleight_of_hand");
    expect(action("je dérobe l'anneau de Mabelle")).toBe("sleight_of_hand");
  });

  it("voler dans les airs n'est pas un vol", () => {
    expect(action("je vole au-dessus du toit")).toBeNull();
    expect(action("je vole vers la tour")).toBeNull();
  });
});
