import { readFileSync } from "node:fs";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import LigneDeSelle from "@/components/shell/combat/LigneDeSelle";
import LumiereDeLaCreature from "@/components/shell/combat/LumiereDeLaCreature";
import RangeeDAction from "@/components/shell/initiative/RangeeDAction";
import RangeeDegager from "@/components/shell/initiative/RangeeDegager";
import RangeesLancer from "@/components/shell/initiative/RangeesLancer";
import RangeesLegendaires from "@/components/shell/initiative/RangeesLegendaires";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import type { SelleDuVolet } from "./selleDuVolet";
import messages from "@/messages/fr.json";

/** V4-205 : les quatre familles de rangées rendent le même composant. */

function rendre(enfant: ReactNode): string {
  // eslint-disable-next-line react/no-children-prop
  return renderToStaticMarkup(createElement(NextIntlClientProvider, { locale: "fr", messages, timeZone: "UTC", children: enfant }));
}

const compter = (html: string) => html.split("data-rangee-d-action").length - 1;

const acteur = { id: "ogre", label: "L'ogre", conditions: ["grappled"], resources_used: {} } as unknown as CombatParticipantRow;
const contexte = { acteur, participants: [acteur], worldSlug: "monde", campaignId: "c", combatId: "k", enCours: true, apresJet: () => {}, sonTour: false };

describe("la rangée d'action (V4-205)", () => {
  it("porte le nom, la puce, le détail, le bouton grisé avec sa raison et le résultat dessous", () => {
    const html = rendre(
      createElement(RangeeDAction, {
        nom: "Se dégager",
        puce: "Empoigné par Ysolde",
        detail: "Athlétisme +6 contre DD 13",
        boutons: [{ libelle: "Tenter ▸", onClick: () => {}, inactif: true, raison: "Hors de portée" }],
        resultat: { faits: ["Raté."], erreur: false },
      }),
    );
    expect(html).toContain("Empoigné par Ysolde");
    expect(html).toContain("Athlétisme +6 contre DD 13");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*title="Hors de portée"/);
    expect(html).toContain('role="status"');
    expect(html).not.toContain('role="group"');
  });

  it("montre le choix déplié sous la rangée, avec son titre", () => {
    const html = rendre(createElement(RangeeDAction, { nom: "Fireball", boutons: [], titreDuChoix: "Cibles de Fireball" }, "Kaëlis"));
    expect(html).toContain('aria-label="Cibles de Fireball"');
    expect(html).toContain("Kaëlis");
  });

  it("sert les sorts et sauvegardes, « Se dégager » et les actions légendaires", () => {
    const lancer = rendre(createElement(RangeesLancer, { lancables: [{ kind: "sauvegarde", cle: "Souffle", nom: "Souffle", usages: null, reste: null, dd: 14, recharge: false, zone: null }], contexte }));
    expect(compter(lancer)).toBe(1);
    expect(compter(rendre(createElement(RangeeDegager, { contexte })))).toBe(1);
    const legendaires = { budget: 3, restant: 3, actions: [{ nom: "Détecter", texte: "", cout: 1, possible: true, verrouillee: false, jeu: { kind: "geste" } }] };
    const rendu = rendre(createElement(RangeesLegendaires, { legendaires: legendaires as never, contexte, ouvrirAttaque: () => {} }));
    expect(compter(rendu)).toBe(1);
  });

  it("aucune des quatre familles ne recompose la rangée à la main", () => {
    // La Paume vibratoire n'a de rangée qu'après sa lecture au serveur : son code est vérifié, comme les autres.
    for (const fichier of ["RangeesLancer", "RangeeDegager", "RangeesLegendaires", "RangeesPaumeVibratoire"]) {
      const source = readFileSync(`components/shell/initiative/${fichier}.tsx`, "utf8");
      expect(source, fichier).toContain("<RangeeDAction");
      expect(source, fichier).not.toContain("bg-panel-sunken");
    }
  });

  it("V4-206 : l'action de base garde sa phrase entière et son petit « i »", () => {
    const html = rendre(createElement(RangeeDAction, { nom: "Esquiver", texte: "Jusqu'au début de ton prochain tour.", info: "i", boutons: [{ libelle: "Esquiver", onClick: () => {} }] }));
    expect(html).toContain("Jusqu&#x27;au début de ton prochain tour.");
    expect(html).not.toContain("truncate");
  });

  it("V4-206 : « Verbe ▸ » seulement quand il reste un choix à faire", () => {
    const selle = (s: SelleDuVolet, estMj = false) => rendre(createElement(LigneDeSelle, { campaignId: "c", combatId: "k", participantId: "p", selle: s, estMj }));
    const monture = { id: "m", label: "Cheval" };
    expect(selle({ kind: "a_pied", montures: [monture] })).toContain("Monter ▸");
    expect(selle({ kind: "a_pied", montures: [] })).toBe("");
    const enSelle = selle({ kind: "cavalier", monture, controlee: true });
    expect(enSelle).toContain("Descendre");
    expect(enSelle).not.toContain("▸");
    expect(enSelle).toContain("Se désengager");
    // La bascule Contrôlée / Libre n'est qu'au MJ.
    expect(enSelle).not.toContain("aria-pressed");
    expect(selle({ kind: "monture", cavalier: monture, controlee: false })).toBe("");
    expect(selle({ kind: "monture", cavalier: monture, controlee: false }, true)).toMatch(/aria-pressed="true"[^>]*>Libre/);

    const lumiere = (conditions: string[]) => rendre(createElement(LumiereDeLaCreature, { conditions, occupe: false, permis: true, onChanger: () => {} }));
    expect(lumiere([])).toContain("Allumer ▸");
    expect(lumiere(["lumiere:torch"])).toMatch(/Torche.*Éteindre/);
  });

  it("V4-206 : plus aucune rangée écrite à part dans le combat", () => {
    for (const fichier of ["combat/SeLibererDeZone", "combat/SeTenirPret", "combat/LigneDeSelle", "combat/LumiereDeLaCreature", "combat/VoletDeCombat", "initiative/RangeesObjetsJetes"]) {
      expect(readFileSync(`components/shell/${fichier}.tsx`, "utf8"), fichier).toContain("<RangeeDAction");
    }
  });
});
