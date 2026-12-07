import { describe, expect, it } from "vitest";
import { soloSystemPrompt } from "./narrationPrompt";
import { DEFAULT_RECIT, REGISTRE_PAR_DEFAUT } from "../campaigns/recit";

describe("soloSystemPrompt — la consigne du MJ, réglée par la partie", () => {
  it("par défaut : le « tu », le registre de l'auteur, aucun contenu mature mentionné (V3.2-91)", () => {
    const prompt = soloSystemPrompt(DEFAULT_RECIT, "narrate_turn");
    expect(prompt).toContain("deuxième personne du singulier");
    expect(prompt).toContain(REGISTRE_PAR_DEFAUT);
    expect(prompt).not.toContain("SCÈNES INTIMES");
    expect(prompt).not.toContain("VIOLENCE CRUE");
    expect(prompt).not.toContain("THÈMES DURS");
    expect(prompt).not.toContain("Le style voulu par la table");
    expect(prompt).toContain("narrate_turn");
  });

  it("la personne suit le réglage, les PNJ restent à la troisième", () => {
    expect(soloSystemPrompt({ ...DEFAULT_RECIT, personne: "vous" }, "t")).toContain("Vous poussez la porte");
    const il = soloSystemPrompt({ ...DEFAULT_RECIT, personne: "il" }, "t");
    expect(il).toContain("troisième personne, en nommant son personnage");
    expect(il).toContain("Les PNJ restent toujours à la troisième personne");
  });

  it("un registre vide retire la section, sans laisser de titre orphelin", () => {
    expect(soloSystemPrompt({ ...DEFAULT_RECIT, registre: "  " }, "t")).not.toContain("LE REGISTRE DE CETTE PARTIE");
  });

  it("scènes intimes allumées : le style de la table entre, la limite d'âge reste", () => {
    const prompt = soloSystemPrompt({ ...DEFAULT_RECIT, scenes_intimes: true, style_intime: "Précis et cru." }, "t");
    expect(prompt).toContain("permises dans cette partie");
    expect(prompt).toContain("Précis et cru.");
    expect(prompt).toContain("que des personnages adultes");
  });

  it("scènes intimes coupées (V3.2-105) : ni le style saisi, ni la section ne sont envoyés", () => {
    const prompt = soloSystemPrompt({ ...DEFAULT_RECIT, scenes_intimes: false, style_intime: "Précis et cru." }, "t");
    expect(prompt).not.toContain("Précis et cru.");
    expect(prompt).not.toContain("SCÈNES INTIMES");
  });

  it("V3.2-91 : violence crue allumée, sa section entre ; coupée, rien", () => {
    expect(soloSystemPrompt({ ...DEFAULT_RECIT, violence_crue: true }, "t")).toContain("LA VIOLENCE\n");
    expect(soloSystemPrompt({ ...DEFAULT_RECIT, violence_crue: false }, "t")).not.toContain("LA VIOLENCE");
  });

  it("V3.2-91 : thèmes durs allumés, leur section entre avec la limite qu'aucun réglage ne lève", () => {
    const prompt = soloSystemPrompt({ ...DEFAULT_RECIT, themes_durs: true }, "t");
    expect(prompt).toContain("LES THÈMES DURS");
    expect(prompt).toContain("jamais complaisante");
    expect(soloSystemPrompt(DEFAULT_RECIT, "t")).not.toContain("THÈMES DURS");
  });

  it("V3.2-174 : chaque ton choisit sa consigne, et un seul ton entre par contenu", () => {
    const intime = (ton: "modest" | "romantic" | "raw") => soloSystemPrompt({ ...DEFAULT_RECIT, scenes_intimes: true, ton_intime: ton }, "t");
    expect(intime("modest")).toContain("Ton pudique");
    expect(intime("modest")).toContain("fondu au noir avant l'acte");
    expect(intime("romantic")).toContain("Ton romancé");
    expect(intime("raw")).toContain("Ton cru");
    expect(intime("raw")).toContain("sans ellipse ni fondu au noir");
    expect(intime("raw")).not.toContain("Ton romancé");
    expect(intime("raw")).toContain("que des personnages adultes");
    expect(soloSystemPrompt({ ...DEFAULT_RECIT, violence_crue: true, ton_violence: "raw" }, "t")).toContain("os brisés");
    expect(soloSystemPrompt({ ...DEFAULT_RECIT, themes_durs: true, ton_durs: "modest" }, "t")).toContain("restent hors champ");
  });

  it("V3.2-174 : les précisions de la table suivent le ton, pour chacun des trois contenus", () => {
    const prompt = soloSystemPrompt(
      { ...DEFAULT_RECIT, violence_crue: true, style_violence: "Comme dans un film de Peckinpah.", themes_durs: true, style_durs: "Jamais d'animaux." },
      "t",
    );
    expect(prompt).toContain("Comme dans un film de Peckinpah.");
    expect(prompt).toContain("Jamais d'animaux.");
    expect(prompt.indexOf("Ton romancé")).toBeLessThan(prompt.indexOf("Comme dans un film de Peckinpah."));
  });

  it("V3.2-174 : un contenu coupé n'envoie ni son ton ni ses précisions", () => {
    const prompt = soloSystemPrompt({ ...DEFAULT_RECIT, ton_violence: "raw", style_violence: "Peckinpah", ton_durs: "raw", style_durs: "x-durs" }, "t");
    expect(prompt).not.toContain("Ton cru");
    expect(prompt).not.toContain("Peckinpah");
    expect(prompt).not.toContain("x-durs");
  });

  it("le temps ne saute que sur décision du joueur, et l'IA ne prend jamais la main du personnage", () => {
    const prompt = soloSystemPrompt(DEFAULT_RECIT, "t");
    expect(prompt).toContain("Le temps ne saute que si le joueur l'a décidé");
    expect(prompt).toContain("tu ne fais pas dormir le personnage s'il ne l'a pas écrit");
    expect(prompt).toContain("Agentivité absolue");
  });
});
