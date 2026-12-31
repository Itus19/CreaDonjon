import { describe, expect, it } from "vitest";
import { lireLePas } from "@/src/core/worldgen/history/donjons/marche";
import { lieux, profond, resume } from "@/src/core/worldgen/history/donjons/essai";
import { niveauDe } from "@/src/core/worldgen/history/donjons/niveau";
import { profondeurDe } from "@/src/core/worldgen/history/donjons/profondeur";
import { piecesDuNiveau } from "./donjonsFr";
import { interpretIntent } from "@/src/core/rules/intent";
import { testsProbables } from "@/src/core/rules/testsProbables";
import { CATALOGUE_DES_TESTS_FR } from "./testsDeLaFiche";
import { TESTS_PROBABLES_FR } from "./testsProbablesFr";
import { MARCHE_FR } from "./fr";
import { gestesDuNiveau, regletteEnMots, usureEnMots } from "./vueDuDonjonFr";

const niveaux = lieux.flatMap((l) => (profondeurDe(l, profond, resume) > 1 ? [1, 2].map((r) => niveauDe(l, r, { world: profond, resume })!) : []));

describe("ce que l'onglet Plan dit d'un donjon (V4-359)", () => {
  it("chaque bouton écrit une phrase que le moteur lit comme prévu, depuis toutes les salles", () => {
    let lus = 0;
    const dites = new Set<string>();
    for (const niveau of niveaux) {
      const noms = piecesDuNiveau(niveau).map((r) => r.name);
      for (let ici = 0; ici < niveau.salles.length; ici++) {
        for (const visitees of [new Set([niveau.salles[ici]!.id]), new Set(niveau.salles.map((s) => s.id))]) {
          for (const g of gestesDuNiveau({ niveau, ici, visitees, noms, duMj: false })) {
            const pas = lireLePas({ texte: g.phrase, niveau, ici, visitees, noms, lex: MARCHE_FR });
            const voulu = g.libelle === "Descendre" ? { kind: "descendre" } : g.libelle === "Remonter" ? { kind: "remonter" } : g.libelle === "Sortir" ? { kind: "dehors" } : { kind: "salle", salle: noms.indexOf(g.libelle.replace(" (jamais vue)", "")) };
            expect(pas, `${g.phrase} parmi ${noms.join(" | ")}`).toEqual(voulu);
            lus++;
            if (dites.has(g.phrase)) continue;
            dites.add(g.phrase);
            expect(interpretIntent(g.phrase, CATALOGUE_DES_TESTS_FR).kind, g.phrase).toBe("free");
            expect(testsProbables(g.phrase, CATALOGUE_DES_TESTS_FR, TESTS_PROBABLES_FR), g.phrase).toBeNull();
          }
        }
      }
    }
    expect(lus).toBeGreaterThan(200);
  });
  it("ce qui est derrière une porte fermée ne s'écrit nulle part", () => {
    for (const niveau of niveaux) {
      const noms = piecesDuNiveau(niveau).map((r) => r.name);
      const ferme = niveau.liens.find((l) => l.acces === "closed");
      if (!ferme) continue;
      const [ici, derriere] = ferme.salles;
      if (niveau.liens.some((l) => l !== ferme && l.salles.includes(ici) && l.salles.includes(derriere))) continue;
      const dits = gestesDuNiveau({ niveau, ici, visitees: new Set([niveau.salles[ici]!.id]), noms, duMj: false }).map((g) => g.phrase);
      expect(dits).not.toContain(`Je vais dans ${noms[derriere]!.charAt(0).toLowerCase()}${noms[derriere]!.slice(1)}.`);
    }
  });
  it("la réglette nomme les niveaux, et ne dit pas combien il en reste", () => {
    expect(regletteEnMots([{ rang: 1, etat: "seen", salles: 1, descentes: [0] }, { rang: 2, etat: "here", salles: 3, descentes: [] }, { rang: 3, etat: "unknown", salles: 0, descentes: [] }], () => ["Le puits"])).toEqual([
      { rang: 1, etat: "seen", nom: "Le premier niveau", detail: "1 salle vue · descente : le puits" },
      { rang: 2, etat: "here", nom: "Le deuxième niveau", detail: "3 salles vues" },
      { rang: 3, etat: "unknown", nom: "Le troisième niveau", detail: "Une descente y mène ; personne n'y est encore allé." },
    ]);
  });
  it("ce qui s'use se lit, sans rien compter de neuf", () => {
    const sac = { porteKg: 31.6, maxKg: 110 };
    expect(usureEnMots({ effets: [], eclaire: false, rations: 2, debout: 14, sac })).toEqual(["Aucune lumière portée", "Rations : 2", "Debout depuis 14 h", "Sac : 32 kg sur 110"]);
    const torche = { effectId: "lumiere", label: "Torche allumée", remainingRounds: 395 } as Parameters<typeof usureEnMots>[0]["effets"][number];
    expect(usureEnMots({ effets: [torche], eclaire: true, rations: 0, debout: null, sac })).toEqual(["Torche allumée : 40 min", "Rations : 0", "Sac : 32 kg sur 110"]);
  });
});
