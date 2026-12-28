import { readdirSync, readFileSync } from "node:fs";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import RangeeDAction from "@/components/shell/initiative/RangeeDAction";
import RangeeDegager from "@/components/shell/initiative/RangeeDegager";
import ChoixDeLActionRestante from "@/components/shell/combat/ChoixDeLActionRestante";
import LigneDeSelle from "@/components/shell/combat/LigneDeSelle";
import LumiereDeLaCreature from "@/components/shell/combat/LumiereDeLaCreature";
import SeTenirPret from "@/components/shell/combat/SeTenirPret";
import RangeesObjetsJetes from "@/components/shell/initiative/RangeesObjetsJetes";
import RangeesLancer from "@/components/shell/initiative/RangeesLancer";
import RangeesLegendaires from "@/components/shell/initiative/RangeesLegendaires";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import messages from "@/messages/fr.json";

/** V4-205, V4-206 : toutes les familles de rangées rendent le même composant. */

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

  it("repliée, elle ne montre pas le titre de son choix, même avec plusieurs enfants possibles", () => {
    expect(rendre(createElement(RangeeDAction, { nom: "Aider", titreDuChoix: "Qui aider ?" }, false, null))).not.toContain("Qui aider ?");
  });

  it("montre une phrase entière et le petit « i » quand la rangée a sa fiche courte", () => {
    const html = rendre(createElement(RangeeDAction, { nom: "Esquiver", detail: "Une longue phrase.", detailEntier: true, fiche: { regle: { worldSlug: "monde", nom: "Esquiver", texte: "Une longue phrase." } } }));
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).not.toContain("truncate");
  });

  it("V4-206 : l'action tenue prête, les objets jetés, la selle et la lumière sont des rangées", () => {
    const rien = () => {};
    const ids = { campaignId: "c", combatId: "k", participantId: "p" };
    const objet = { inventoryId: "o1", cle: "acid", activationId: "a", geste: "throw", qty: 2, resume: "2d6 acide" } as never;
    const rendus: Record<string, string> = {
      pret: rendre(createElement(SeTenirPret, { ...ids, nom: "Kaëlis" })),
      objets: rendre(createElement(RangeesObjetsJetes, { objets: [objet], nomDe: () => "Acide", armes: [], contexte: { ...contexte, acteur: { ...acteur, entity_id: "e" } } })),
      aPied: rendre(createElement(LigneDeSelle, { ...ids, estMj: false, selle: { kind: "a_pied", montures: [{ id: "m", label: "Épona" }] } })),
      enSelle: rendre(createElement(LigneDeSelle, { ...ids, estMj: true, selle: { kind: "cavalier", monture: { id: "m", label: "Épona" }, controlee: true } })),
      sansLumiere: rendre(createElement(LumiereDeLaCreature, { conditions: [], occupe: false, permis: true, onChanger: rien })),
      torche: rendre(createElement(LumiereDeLaCreature, { conditions: ["lumiere:torch"], occupe: false, permis: true, onChanger: rien })),
    };
    for (const [quoi, html] of Object.entries(rendus)) expect(compter(html), quoi).toBe(1);
    expect(rendus.pret).toContain("Préparer ▸");
    expect(rendus.objets).toContain("×2 · 2d6 acide");
    expect(rendus.aPied).toContain("Monter ▸");
    // En selle, les ordres et le mode restent en vue, sans toucher de plus.
    for (const mot of ["Descendre", "Foncer", "Se désengager", "Esquiver", "Contrôlée", "Libre"]) expect(rendus.enSelle).toContain(mot);
    expect(rendus.sansLumiere).toContain("Allumer ▸");
    expect(rendus.torche).toContain("Torche");
    expect(rendus.torche).toContain("Éteindre");
  });

  it("une monture ne montre sa rangée qu'au MJ, et personne n'en voit sans monture possible", () => {
    const ids = { campaignId: "c", combatId: "k", participantId: "p", estMj: false };
    expect(rendre(createElement(LigneDeSelle, { ...ids, selle: { kind: "monture", cavalier: { id: "x", label: "Kaëlis" }, controlee: true } }))).toBe("");
    expect(rendre(createElement(LigneDeSelle, { ...ids, selle: { kind: "a_pied", montures: [] } }))).toBe("");
  });

  it("les choix d'Influencer, Étudier et Utiliser attendent leur lecture, puis montrent les cibles et les outils", () => {
    const choix = (branche: "influencer" | "etudier" | "utiliser", options: unknown) => rendre(createElement(ChoixDeLActionRestante, { branche, estMj: false, occupe: false, options: options as never, onJouer: () => {} }));
    expect(choix("influencer", null)).toContain("Lecture des créatures");
    const options = { cibles: [{ id: "g", label: "Gobelin", influences: ["persuasion"], etude: "nature" }], outils: [] };
    expect(choix("influencer", options)).toContain("Persuasion");
    expect(choix("etudier", options)).toContain("Gobelin (Nature)");
    expect(choix("utiliser", options)).toContain("Aucun outil du sac");
  });

  it("aucun composant du combat ne recompose la rangée à la main", () => {
    // Certaines familles n'ont de rangée qu'après leur lecture au serveur : tout le code des deux dossiers est vérifié.
    for (const dossier of ["components/shell/initiative", "components/shell/combat"]) {
      for (const fichier of readdirSync(dossier).filter((f) => f.endsWith(".tsx") && f !== "RangeeDAction.tsx")) {
        expect(readFileSync(`${dossier}/${fichier}`, "utf8"), fichier).not.toContain("rounded-xl border border-edge bg-panel-sunken px-2.5 py-1.5");
      }
    }
    for (const fichier of ["initiative/RangeesLancer", "initiative/RangeeDegager", "initiative/RangeesLegendaires", "initiative/RangeesPaumeVibratoire", "initiative/RangeesObjetsJetes", "initiative/ActionsParticipant", "combat/SeLibererDeZone", "combat/SeTenirPret", "combat/LigneDeSelle", "combat/LumiereDeLaCreature", "combat/VoletDeCombat", "combat/CreaturePilotee"]) {
      expect(readFileSync(`components/shell/${fichier}.tsx`, "utf8"), fichier).toContain("<RangeeDAction");
    }
  });
});
