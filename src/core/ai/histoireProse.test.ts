import { describe, expect, it } from "vitest";
import { blocHistoire } from "../worldgen/history/histoire";
import { lignesDuBlocHistoire, messagesProseHistoire, verifierProseHistoire } from "./histoireProse";

const lignes = [
  "An 312 : Fondation de Vieille-Tour par le royaume d'Aldmar.",
  "An 540 : Famine : la ville perd le tiers de ses gens.",
  "An 701 : Prise par Corvène après le siège de Brume.",
];

describe("verifierProseHistoire", () => {
  it("accepte une prose qui ne cite que la liste", () => {
    const prose =
      "En l'an 312, le royaume d'Aldmar fonda Vieille-Tour sur la colline. La famine de 540 emporta le tiers des gens, et Corvène prit la ville en 701, après le siège de Brume.";
    expect(verifierProseHistoire(prose, lignes)).toEqual({ ok: true });
  });

  it("refuse une prose qui invente une date", () => {
    const prose = "Vieille-Tour fut fondée en 312 et pillée en 455 par Corvène.";
    expect(verifierProseHistoire(prose, lignes)).toEqual({ ok: false, annees: ["455"], noms: [] });
  });

  it("refuse une prose qui invente un nom, au milieu comme en tête de phrase", () => {
    const prose = "Le roi Ulric fonda la ville en 312. Mordrane la prit ensuite.";
    expect(verifierProseHistoire(prose, lignes)).toEqual({ ok: false, annees: [], noms: ["Ulric", "Mordrane"] });
  });

  it("admet un mot courant en tête de phrase, accents et casse ignorés", () => {
    const prose = "Longtemps, Vieille-Tour prospéra. Famine et siège la frappèrent : ALDMAR ne la sauva pas.";
    expect(verifierProseHistoire(prose, lignes)).toEqual({ ok: true });
  });

  it("vérifie un nom composé en entier", () => {
    expect(verifierProseHistoire("Vieille-Brume tomba.", lignes)).toEqual({ ok: false, annees: [], noms: ["Vieille-Brume"] });
  });
});

describe("lignesDuBlocHistoire", () => {
  it("rend le texte de chaque paragraphe de la section", () => {
    const bloc = blocHistoire([{ year: 312, text: "Fondation." }]);
    expect(lignesDuBlocHistoire(bloc)).toEqual(["An 312 : Fondation."]);
  });
});

describe("messagesProseHistoire", () => {
  it("encadre la liste comme donnée et dit de ne rien ajouter", () => {
    const [system, user] = messagesProseHistoire(lignes, "Ton sombre.");
    expect(system?.content).toMatch(/n'ajoute/i);
    expect(user?.content).toContain('<donnee source="histoire-datee">');
    expect(user?.content).toContain(lignes[2]);
    expect(user?.content).toContain("Ton sombre.");
  });
});
