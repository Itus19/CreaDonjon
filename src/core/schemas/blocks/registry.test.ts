import { describe, expect, it } from "vitest";
import { BLOCK_TYPES, defaultBlockData, imposedVisibility, validateBlockData } from "./registry";

describe("registry des blocs de wiki", () => {
  it("valide les donnees par defaut de chaque type", () => {
    for (const blockType of BLOCK_TYPES) {
      expect(() => validateBlockData(blockType, defaultBlockData(blockType))).not.toThrow();
    }
  });

  it("rejette un __v manquant", () => {
    expect(() => validateBlockData("infobox", { entries: [] })).toThrow();
  });

  it("rejette une donnee qui ne correspond pas au type", () => {
    expect(() => validateBlockData("infobox", { __v: 1, images: [] })).toThrow();
  });

  it("valide un infobox avec des entrees", () => {
    const data = { __v: 1, entries: [{ label: "Population", value: "12 000" }] };
    expect(validateBlockData("infobox", data)).toEqual(data);
  });

  it("valide une image avec une legende (mise en page par defaut ajoutee)", () => {
    const data = { __v: 1, url: "https://example.com/bram.png", caption: "Bram" };
    expect(validateBlockData("image", data)).toEqual({
      ...data,
      wrapMode: "intercalate",
      // V2.1-11 : un bloc pose avant l'ancrage explicite reste dans le fil de
      // la fiche. `wrapMode` survit sans etre reecrit — c'est `planImageAnchors`
      // qui le traduit au rendu, jamais une migration.
      placement: "flow",
      anchor: null,
      anchorFlow: "float",
      align: "center",
      sizePct: 100,
      useAsWikiBackground: false,
      // V2.1-11 lot 2 : defaut `false`, donc un bloc coche « fond de page »
      // avant ce lot reste retire du corps de la fiche, comme avant.
      alsoShowInFlow: false,
      // V2.1-11 lot 3 : `0` = aucune parallaxe, donc aucun composant client
      // monte. Un bloc pose avant ce lot reste rendu entierement cote serveur.
      parallaxPct: 0,
      backgroundBlurPx: 20,
      fadeMs: 600,
    });
  });

  it("valide une image ancree dans un bloc texte (cote par defaut : avant le segment)", () => {
    const data = {
      __v: 1,
      url: "https://example.com/bram.png",
      caption: "Bram à la forge",
      placement: "anchored",
      anchor: { blockId: "b-1", segmentId: "s-2" },
      anchorFlow: "break",
    };
    expect(validateBlockData("image", data)).toMatchObject({
      caption: "Bram à la forge",
      placement: "anchored",
      anchor: { blockId: "b-1", segmentId: "s-2", position: "before" },
      anchorFlow: "break",
    });
  });

  it("valide un custom_table", () => {
    const data = { __v: 1, columns: ["Nom", "Role"], rows: [{ Nom: "Bram", Role: "Forgeron" }] };
    expect(validateBlockData("custom_table", data)).toEqual(data);
  });

  it("valide un random_table avec une reference d'entite", () => {
    const data = {
      __v: 1,
      key: "rumeurs",
      die: "d20",
      entries: [
        {
          range: { min: 1, max: 3 },
          weight: 3,
          text: "Un enfant a disparu près du vieux moulin.",
          refs: [{ kind: "entity" as const, id: "ent_moulin" }],
        },
      ],
      unique_draws: false,
    };
    expect(validateBlockData("random_table", data)).toEqual(data);
  });

  it("rejette une notation de dé invalide sur random_table", () => {
    const data = {
      __v: 1,
      key: "rumeurs",
      die: "20",
      entries: [{ range: { min: 1, max: 20 }, weight: 20, text: "x" }],
      unique_draws: false,
    };
    expect(() => validateBlockData("random_table", data)).toThrow();
  });

  it("valide un texte avec des segments", () => {
    const data = {
      __v: 1,
      segments: [
        {
          id: "s1",
          blockType: "paragraph" as const,
          visibility: { level: "public" as const, scopeId: null },
          content: [{ t: "text" as const, v: "Un texte." }],
          align: "left" as const,
        },
      ],
    };
    // V2.1-14 : `dropCap` absent des donnees anterieures, pose a `false`
    // par le schema — c'est precisement ce qui evite une migration.
    expect(validateBlockData("text", data)).toEqual({ ...data, dropCap: false });
  });
});

describe("imposedVisibility : les blocs toujours réservés au MJ", () => {
  it("force le bloc « Régime » en visibilité MJ, quoi que demande le client", () => {
    expect(imposedVisibility("regime", { visibilityLevel: "public", visibilityScopeId: null })).toEqual({ visibilityLevel: "gm", visibilityScopeId: null });
    expect(imposedVisibility("regime", { visibilityLevel: "restricted", visibilityScopeId: "x" })).toEqual({ visibilityLevel: "gm", visibilityScopeId: null });
    // V3.2-124 : les retouches des plans disent où est caché ce qu'on a posé.
    expect(imposedVisibility("space_plan", { visibilityLevel: "public", visibilityScopeId: null })).toEqual({ visibilityLevel: "gm", visibilityScopeId: null });
  });

  it("laisse les autres blocs à la visibilité demandée", () => {
    const demande = { visibilityLevel: "public", visibilityScopeId: null };
    expect(imposedVisibility("settlement", demande)).toEqual(demande);
  });
});
