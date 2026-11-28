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
    expect(soloSystemPrompt({ ...DEFAULT_RECIT, violence_crue: true }, "t")).toContain("LA VIOLENCE CRUE");
    expect(soloSystemPrompt({ ...DEFAULT_RECIT, violence_crue: false }, "t")).not.toContain("VIOLENCE CRUE");
  });

  it("V3.2-91 : thèmes durs allumés, leur section entre avec la limite qu'aucun réglage ne lève", () => {
    const prompt = soloSystemPrompt({ ...DEFAULT_RECIT, themes_durs: true }, "t");
    expect(prompt).toContain("LES THÈMES DURS");
    expect(prompt).toContain("jamais complaisante");
    expect(soloSystemPrompt(DEFAULT_RECIT, "t")).not.toContain("THÈMES DURS");
  });

  it("le temps ne saute que sur décision du joueur, et l'IA ne prend jamais la main du personnage", () => {
    const prompt = soloSystemPrompt(DEFAULT_RECIT, "t");
    expect(prompt).toContain("Le temps ne saute que si le joueur l'a décidé");
    expect(prompt).toContain("tu ne fais pas dormir le personnage s'il ne l'a pas écrit");
    expect(prompt).toContain("Agentivité absolue");
  });
});
