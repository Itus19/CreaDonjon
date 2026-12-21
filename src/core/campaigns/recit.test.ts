import { describe, expect, it } from "vitest";
import { DEFAULT_RECIT, REGISTRE_MAX, STYLE_MATURE_MAX, mergeRecit, parseRecit, sansRecit, zRecitPatch } from "./recit";

describe("réglage « Récit » (V3.2-5)", () => {
  it("une colonne vide donne le défaut : « tu », registre de l'auteur, scènes intimes coupées", () => {
    expect(parseRecit(undefined)).toEqual(DEFAULT_RECIT);
    expect(DEFAULT_RECIT.scenes_intimes).toBe(false);
  });

  it("une valeur illisible retombe sur le défaut, jamais sur « scènes intimes permises »", () => {
    expect(parseRecit({ personne: "elle", scenes_intimes: "oui" })).toEqual(DEFAULT_RECIT);
  });

  it("un registre volontairement vide est gardé tel quel", () => {
    expect(parseRecit({ registre: "" }).registre).toBe("");
  });

  it("le schéma d'écriture refuse une clé inconnue et un texte trop long", () => {
    expect(zRecitPatch.safeParse({ ton: "léger" }).success).toBe(false);
    expect(zRecitPatch.safeParse({ registre: "x".repeat(REGISTRE_MAX + 1) }).success).toBe(false);
    expect(zRecitPatch.safeParse({ personne: "vous" }).success).toBe(true);
  });

  it("V3.2-91 : violence crue et thèmes durs coupés par défaut, et une valeur illisible les laisse coupés", () => {
    expect(DEFAULT_RECIT.violence_crue).toBe(false);
    expect(DEFAULT_RECIT.themes_durs).toBe(false);
    expect(parseRecit({ violence_crue: "oui", themes_durs: 1 })).toEqual(DEFAULT_RECIT);
    expect(parseRecit({ violence_crue: true }).violence_crue).toBe(true);
    expect(mergeRecit(DEFAULT_RECIT, { themes_durs: true }).themes_durs).toBe(true);
    expect(zRecitPatch.safeParse({ violence_crue: true, themes_durs: false }).success).toBe(true);
  });

  it("V3.2-174 : chaque contenu mature part en ton romancé, et un ton illisible y retombe", () => {
    expect([DEFAULT_RECIT.ton_intime, DEFAULT_RECIT.ton_violence, DEFAULT_RECIT.ton_durs]).toEqual(["romantic", "romantic", "romantic"]);
    expect(parseRecit({ ton_intime: "explicite", ton_violence: 3 }).ton_intime).toBe("romantic");
    expect(parseRecit({ ton_durs: "raw", style_durs: "Sans détour." })).toEqual({ ...DEFAULT_RECIT, ton_durs: "raw", style_durs: "Sans détour." });
  });

  it("V3.2-174 : une partie d'avant les tons garde son style des scènes intimes", () => {
    const ancienne = parseRecit({ scenes_intimes: true, style_intime: "Précis." });
    expect(ancienne.ton_intime).toBe("romantic");
    expect(ancienne.style_intime).toBe("Précis.");
  });

  it("V3.2-174 : le schéma d'écriture accepte les trois tons et refuse le reste", () => {
    expect(zRecitPatch.safeParse({ ton_intime: "raw", ton_violence: "modest", ton_durs: "romantic" }).success).toBe(true);
    expect(zRecitPatch.safeParse({ ton_intime: "cru" }).success).toBe(false);
    expect(zRecitPatch.safeParse({ style_violence: "x".repeat(STYLE_MATURE_MAX + 1) }).success).toBe(false);
    expect(mergeRecit(DEFAULT_RECIT, { ton_violence: "raw" }).ton_violence).toBe("raw");
  });

  it("fusionne champ par champ", () => {
    expect(mergeRecit(DEFAULT_RECIT, { scenes_intimes: true })).toEqual({ ...DEFAULT_RECIT, scenes_intimes: true });
    expect(mergeRecit(DEFAULT_RECIT, undefined)).toBe(DEFAULT_RECIT);
  });
});

describe("V4-225 : le cran « sans récit »", () => {
  it("une partie sans cran garde le récit, et un cran illisible y retombe", () => {
    expect(DEFAULT_RECIT.cran).toBe("recit");
    expect(parseRecit({}).cran).toBe("recit");
    expect(parseRecit({ cran: "enorme" }).cran).toBe("recit");
    expect(sansRecit(parseRecit({}))).toBe(false);
  });

  it("le cran aucun se lit, s'écrit et se change en cours de partie", () => {
    expect(zRecitPatch.safeParse({ cran: "aucun" }).success).toBe(true);
    expect(zRecitPatch.safeParse({ cran: "autre" }).success).toBe(false);
    const sans = mergeRecit(DEFAULT_RECIT, { cran: "aucun" });
    expect(sansRecit(sans)).toBe(true);
    expect(parseRecit(sans)).toEqual(sans);
    expect(sansRecit(mergeRecit(sans, { cran: "recit" }))).toBe(false);
  });
});
