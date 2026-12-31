import type { JeuDeNaissance } from "./naitre";

/** Des compétences, des dons et des origines inventés pour les tests (V5-25) : les vraies listes sont des données du ruleset de l'auteur. */
export const JEU_D_ESSAI: JeuDeNaissance = {
  competences: [
    { key: "t-corps", name: "Corps d'essai", family: "fond", core: "vigor" },
    { key: "t-force", name: "Force d'essai", family: "fond", core: "power" },
    { key: "t-fer", name: "Fer", family: "metiers", trains: "power" },
    { key: "t-pain", name: "Pain", family: "metiers", trains: "vigor" },
    { key: "t-prix", name: "Prix", family: "parole" },
    { key: "t-passe", name: "Passé", family: "savoirs", checks: ["history"] },
    { key: "t-saut", name: "Saut", family: "corps" },
    { key: "t-feu", name: "Feu", family: "magie" },
  ],
  dons: [
    { key: "d-tout", name: "Vite", kind: "gift", cost: 3, learning: [{ factor: 1.25 }] },
    { key: "d-main", name: "Mains", kind: "gift", cost: 1, learning: [{ families: ["metiers"], factor: 1.5 }] },
    { key: "d-ame", name: "Élève", kind: "gift", cost: 1, sources: { teacher: { rate: 2.5 }, alone: { rate: 1, up_to: 8 } } },
    { key: "d-sang", name: "Sang", kind: "gift", cost: 2, lineage: true, choose: { kind: "skill", among: ["magie"] }, learning: [{ chosen: true, factor: 1.5 }] },
    { key: "d-rare", name: "Éclat", kind: "gift", cost: 0, drawn: { one_in: 10_000 }, choose: { kind: "skill" }, learning: [{ chosen: true, factor: 2 }] },
    { key: "d-roc", name: "Roc", kind: "gift", cost: 2, vigor_hp: 1, excludes: ["t-verre"] },
    { key: "d-touche", name: "Touche", kind: "gift", cost: 2, missing_share: 0.75 },
    { key: "t-verre", name: "Verre", kind: "flaw", cost: 2, vigor_hp: -1 },
    { key: "t-lent", name: "Lent", kind: "flaw", cost: 3, learning: [{ factor: 0.75 }] },
    { key: "t-boite", name: "Boite", kind: "flaw", cost: 2, caps: [{ skill: "t-saut", level: 5 }] },
    { key: "t-nuit", name: "Nuit blanche", kind: "flaw", cost: 1, day_hours: 6 },
    { key: "t-un", name: "Un", kind: "flaw", cost: 1 },
  ],
  origines: [
    { key: "o-forge", name: "Forge", milieu: "town", skills: [{ choose: { families: ["metiers"] }, level: 5 }, { core_of: 0, level: 3 }, { skill: "t-prix", level: 2 }], literate: "sometimes", lifestyle: "modeste", goods: ["un marteau"] },
    { key: "o-four", name: "Four", milieu: "town", skills: [{ skill: "t-pain", level: 5 }], literate: "no", trades: ["boulang"] },
    { key: "o-mage", name: "École de magie", milieu: "heights", skills: [{ skill: "t-feu", level: 4 }], literate: "yes", needs: ["magic_school"], raised_by: ["institution"] },
    { key: "o-rue", name: "Rue", milieu: "margins", skills: [{ skill: "t-saut", level: 4 }], literate: "no", needs: ["town"], goods: ["une couverture"], raised_by: ["none"] },
  ],
};
