import { describe, expect, it } from "vitest";
import { garderLEcart, zDonjons } from "./donjonsEtat";
import {
  apresLaRecherche, ddDeLaRecherche, essayer, estPret, estResolue, etatInitial, familleDeLOffrande, FORME_DU_MECANISME, hauteurDeLEau, jouerLeGeste, MECANISMES, motSimple, peutChercher,
  type Choix, type EtatDeMecanisme, type GesteDeMecanisme, type Mecanisme, type Solution,
} from "./mecanismes";

/** V4-358 (`specs/histoire-du-monde.md` §32.5) — les huit mécanismes : chacun résolu par la bonne réponse, et par elle seule. */

const CAS: Record<Mecanisme, { solution: Solution; choix: Choix; bons: GesteDeMecanisme[]; mauvais: GesteDeMecanisme[][] }> = {
  key_lock: { solution: { of: "key_lock", key: "s-2" }, choix: { of: "key_lock", keys: ["s-1", "s-2", "s-3"] }, bons: [{ do: "turn_key", key: "s-2" }], mauvais: [[{ do: "turn_key", key: "s-1" }], [{ do: "turn_key", key: "s-3" }]] },
  lever_order: {
    solution: { of: "lever_order", order: ["a", "b", "c"] },
    choix: { of: "lever_order", levers: ["b", "c", "a"] },
    bons: [{ do: "pull", lever: "a" }, { do: "pull", lever: "b" }, { do: "pull", lever: "c" }],
    mauvais: [["b", "a", "c"], ["a", "c", "b"], ["c", "b", "a"]].map((s) => s.map((lever) => ({ do: "pull", lever }))),
  },
  weight_plate: { solution: { of: "weight_plate", min: 26, max: 34 }, choix: { of: "weight_plate", unit: 10, pieces: 12 }, bons: [{ do: "weigh", weight: 30 }], mauvais: [[{ do: "weigh", weight: 20 }], [{ do: "weigh", weight: 40 }]] },
  symbol_match: {
    solution: { of: "symbol_match", wheels: ["stag", "moon"] },
    choix: { of: "symbol_match", wheels: [["stag", "salt"], ["iron", "moon"]] },
    bons: [{ do: "wheel", wheel: 0, symbol: "stag" }, { do: "wheel", wheel: 1, symbol: "moon" }],
    mauvais: [[{ do: "wheel", wheel: 0, symbol: "salt" }, { do: "wheel", wheel: 1, symbol: "moon" }]],
  },
  light_beam: {
    solution: { of: "light_beam", lit: ["sowing", "harvest"], mirror: "stag" },
    choix: { of: "light_beam", sources: ["longest_night", "sowing", "longest_day", "harvest"], targets: ["stag", "salt"] },
    bons: [{ do: "light", source: "harvest" }, { do: "light", source: "sowing" }, { do: "mirror", target: "stag" }],
    mauvais: [
      [{ do: "light", source: "sowing" }, { do: "mirror", target: "stag" }],
      [{ do: "light", source: "harvest" }, { do: "light", source: "sowing" }, { do: "mirror", target: "salt" }],
      [{ do: "light", source: "harvest" }, { do: "light", source: "sowing" }, { do: "light", source: "longest_day" }, { do: "mirror", target: "stag" }],
    ],
  },
  water_level: { solution: { of: "water_level", level: 4 }, choix: { of: "water_level", marks: [1, 2, 3, 4, 5, 6] }, bons: [{ do: "valve", valve: 3 }, { do: "valve", valve: 1 }], mauvais: [[{ do: "valve", valve: 3 }], [{ do: "valve", valve: 3 }, { do: "valve", valve: 2 }]] },
  password: { solution: { of: "password", name: "Élodie de Brac", words: ["elodie de brac", "elodie"] }, choix: { of: "password" }, bons: [{ do: "say", word: "  ÉLODIE de Brac ! " }], mauvais: [[{ do: "say", word: "Brac" }], [{ do: "say", word: "Élodi" }]] },
  offering: { solution: { of: "offering", families: ["flame"] }, choix: { of: "offering" }, bons: [{ do: "offer", family: "flame" }], mauvais: [[{ do: "offer", family: "metal" }]] },
};
const jouer = (m: Mecanisme, gestes: readonly GesteDeMecanisme[]): EtatDeMecanisme =>
  gestes.reduce((e, g) => {
    const suite = jouerLeGeste(e, g, CAS[m].choix);
    if (!suite) throw new Error(`geste refusé : ${JSON.stringify(g)}`);
    return suite;
  }, etatInitial(CAS[m].solution));

describe("les huit mécanismes", () => {
  it.each(MECANISMES)("%s : résolu par la bonne réponse, pas par une autre", (m) => {
    const { solution, bons, mauvais } = CAS[m];
    expect(estResolue(etatInitial(solution), solution)).toBe(false);
    expect(estResolue(jouer(m, bons), solution)).toBe(true);
    expect(mauvais.length).toBeGreaterThan(0);
    for (const gestes of mauvais) {
      expect(estPret(jouer(m, gestes), solution)).toBe(true);
      expect(estResolue(jouer(m, gestes), solution), JSON.stringify(gestes)).toBe(false);
    }
    // L'état d'un autre mécanisme n'ouvre jamais celui-ci.
    for (const autre of MECANISMES) if (autre !== m) expect(estResolue(jouer(autre, CAS[autre].bons), solution)).toBe(false);
  });

  it("chacun a une forme de la grammaire des mécaniques", () => {
    expect(MECANISMES.filter((m) => FORME_DU_MECANISME[m] === "demande")).toEqual(["key_lock", "symbol_match", "password", "offering"]);
  });

  it("un geste qui n'a pas de prise ici est refusé : une clé, un levier, un signe qui n'y sont pas", () => {
    expect(jouerLeGeste({ of: "key_lock", key: null }, { do: "turn_key", key: "s-9" }, CAS.key_lock.choix)).toBeNull();
    expect(jouerLeGeste({ of: "lever_order", pulled: ["a"] }, { do: "pull", lever: "a" }, CAS.lever_order.choix)).toBeNull();
    expect(jouerLeGeste({ of: "symbol_match", wheels: [null, null] }, { do: "wheel", wheel: 1, symbol: "stag" }, CAS.symbol_match.choix)).toBeNull();
    expect(jouerLeGeste({ of: "password", word: null }, { do: "pull", lever: "a" }, CAS.password.choix)).toBeNull();
  });

  it("les vannes et les feux s'ouvrent et se referment ; trois vannes donnent toutes les hauteurs", () => {
    const ouverte = jouer("water_level", [{ do: "valve", valve: 3 }, { do: "valve", valve: 3 }]);
    expect(ouverte).toEqual({ of: "water_level", open: [] });
    const hauteurs = new Set([[], [1], [2], [3], [1, 3], [2, 3], [1, 2, 3]].map(hauteurDeLEau));
    expect([...hauteurs].sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it("un mot se compare sans accents, casse, ponctuation ni article", () => {
    expect(["L'Épée", "le Gué-Noir", "  Éa  "].map(motSimple)).toEqual(["epee", "gue noir", "ea"]);
  });

  it("une chose du sac se range dans sa famille d'après son nom", () => {
    expect(["Pain de seigle", "Torche", "Épée longue", "Gourde d'eau", "Corde de chanvre", "Crâne de loup", "Ambre brut", "Lettre"].map(familleDeLOffrande)).toEqual(["food", "flame", "metal", "water", "cloth", "bone", "gem", null]);
  });
});

describe("répondre", () => {
  const p = { solution: CAS.key_lock.solution, salle: "n2-s1", porte: ["n2-s2", "n2-s3"] as const, jour: 12 };
  const faux: EtatDeMecanisme = { of: "key_lock", key: "s-1" };

  it("sans réponse complète, rien ne se passe", () => {
    expect(essayer({ ...p, etat: { of: "key_lock", key: null }, piege: "pit-trap" })).toEqual({ issue: "pending" });
    expect(essayer({ ...p, solution: CAS.lever_order.solution, etat: { of: "lever_order", pulled: ["b", "a"] }, piege: "pit-trap" })).toEqual({ issue: "pending" });
  });

  it("la bonne réponse ouvre la porte, et la partie s'en souvient", () => {
    const r = essayer({ ...p, etat: { of: "key_lock", key: "s-2" }, piege: "pit-trap" });
    expect(r.issue).toBe("solved");
    if (r.issue !== "solved") return;
    expect(r.ecarts).toEqual([{ kind: "puzzle", room: "n2-s1", day: 12 }, { kind: "door", link: ["n2-s2", "n2-s3"], how: "opened", day: 12 }]);
  });

  it("une erreur fait partir le piège une fois, puis remet à zéro : on peut toujours recommencer", () => {
    const premiere = essayer({ ...p, etat: faux, piege: "pit-trap" });
    expect(premiere).toMatchObject({ issue: "trap", piege: "pit-trap" });
    const seconde = essayer({ ...p, etat: faux, piege: null });
    expect(seconde.issue).toBe("reset");
    for (const r of [premiere, seconde]) expect(r.issue !== "pending" && r.ecarts.at(-1)).toEqual({ kind: "mechanism", room: "n2-s1", state: { of: "key_lock", key: null }, day: 12 });
    // Ce qui en est gardé se relit.
    const d = premiere.issue === "trap" ? premiere.ecarts.reduce((x, e) => garderLEcart(x, "lieu:1", 2, e)!, {}) : {};
    expect(zDonjons.parse(d)).toEqual(d);
  });
});

describe("chercher un indice", () => {
  const rate = (avant: Parameters<typeof apresLaRecherche>[0], competence: "investigation" | "history", jour: number) => apresLaRecherche(avant, { salle: "n1-s1", competence, reussi: false, jour });
  const reussi = (avant: Parameters<typeof apresLaRecherche>[0], competence: "investigation" | "history", jour: number) => apresLaRecherche(avant, { salle: "n1-s1", competence, reussi: true, jour });

  it("deux au plus, par l'une ou l'autre compétence", () => {
    expect(peutChercher(undefined, "history", 3)).toBe("yes");
    const un = reussi(undefined, "history", 3);
    expect(peutChercher(un, "history", 3)).toBe("yes");
    const deux = reussi(un, "investigation", 3);
    expect(deux.found).toEqual(["history", "investigation"]);
    for (const jour of [3, 40]) expect(peutChercher(deux, "history", jour)).toBe("enough");
    expect(reussi(deux, "history", 4).found).toHaveLength(2);
  });

  it("un échec ferme cette compétence jusqu'au lendemain, pas l'autre", () => {
    const e = rate(undefined, "investigation", 3);
    expect(peutChercher(e, "investigation", 3)).toBe("tried_today");
    expect(peutChercher(e, "history", 3)).toBe("yes");
    expect(peutChercher(e, "investigation", 4)).toBe("yes");
    expect(rate(e, "history", 4).failed).toEqual(["history"]);
    // Un indice trouvé le même jour ne rouvre pas ce qui a échoué.
    expect(peutChercher(reussi(e, "history", 3), "investigation", 3)).toBe("tried_today");
  });

  it("le DD monte avec la profondeur", () => {
    expect([1, 3, 4, 6].map(ddDeLaRecherche)).toEqual([15, 15, 20, 20]);
  });
});
