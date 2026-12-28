import { beforeEach, describe, expect, it, vi } from "vitest";
import { apercuDuRecit, morceauEntre, paragraphesFinis } from "@/src/core/ai/conteuse";
import { abonnerRecitEnCours, effacerRecitFini, finirRecit, lireRecitEnCours, recevoirMorceau } from "./recitEnCours";
import { lireEnDeuxTemps, lireLeRecit, reponseDuRecit, reponseEnDeuxTemps } from "./tourEnDeuxTemps";
import type { NarrationTourResponse } from "./types";

const RECIT: NarrationTourResponse = { narration: { text: "La porte cède.", npcReaction: null }, time: null };

beforeEach(() => {
  finirRecit(null);
  effacerRecitFini();
});

describe("le récit en cours (V4-18)", () => {
  it("s'écrit morceau par morceau, puis laisse la place au fil relu", () => {
    const vu = vi.fn();
    const arreter = abonnerRecitEnCours(vu);
    recevoirMorceau({ garde: 0, texte: "La porte" });
    recevoirMorceau({ garde: 8, texte: " cède" });
    expect(lireRecitEnCours()).toBe("La porte cède");
    effacerRecitFini(); // le fil relu pendant l'écriture ne l'efface pas
    expect(lireRecitEnCours()).toBe("La porte cède");
    finirRecit("La porte cède.");
    expect(lireRecitEnCours()).toBe("La porte cède.");
    effacerRecitFini();
    expect(lireRecitEnCours()).toBeNull();
    expect(vu).toHaveBeenCalledTimes(4);
    arreter();
  });

  it("un nouveau récit remplace l'ancien, même si le fil n'a pas été relu ; un récit manqué ne laisse rien", () => {
    recevoirMorceau({ garde: 0, texte: "Ancien" });
    finirRecit("Ancien.");
    recevoirMorceau({ garde: 0, texte: "Neuf" });
    expect(lireRecitEnCours()).toBe("Neuf");
    finirRecit(null);
    expect(lireRecitEnCours()).toBeNull();
  });
});

describe("la réponse, morceaux compris (V4-18)", () => {
  it("passe les morceaux entre le tour et le récit", async () => {
    const ordre: unknown[] = [];
    const res = reponseEnDeuxTemps({ n: 1 }, async (emettre) => {
      emettre({ garde: 0, texte: "La porte" });
      return RECIT;
    });
    expect(await lireEnDeuxTemps(res, (t) => ordre.push(t), (m) => ordre.push(m))).toEqual(RECIT);
    expect(ordre).toEqual([{ n: 1 }, { garde: 0, texte: "La porte" }]);
  });

  it("`.../raconter` rend les morceaux et le récit, sans ligne de tour", async () => {
    const morceaux: unknown[] = [];
    const res = reponseDuRecit(async (emettre) => (emettre({ garde: 0, texte: "La" }), RECIT));
    expect(await lireLeRecit(res, (m) => morceaux.push(m))).toEqual(RECIT);
    expect(morceaux).toHaveLength(1);
  });

  it("l'onglet fermé n'arrête pas le récit : il va au bout sans erreur", async () => {
    let suite!: () => void;
    const attente = new Promise<void>((ok) => (suite = ok));
    const fini = vi.fn();
    const erreur = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = reponseEnDeuxTemps({ n: 1 }, async (emettre) => {
      await attente;
      emettre({ garde: 0, texte: "La" });
      fini();
      return RECIT;
    });
    await res.body!.cancel();
    suite();
    await vi.waitFor(() => expect(fini).toHaveBeenCalled());
    expect(erreur).not.toHaveBeenCalled();
  });
});

describe("l'aperçu montré (V4-18)", () => {
  it("tait la réflexion, un titre ou une balise pas encore finis", () => {
    expect(apercuDuRecit("<think>hm")).toBe("");
    expect(apercuDuRecit("<thi")).toBe("");
    expect(apercuDuRecit("<think>hm</think>\n\nLa porte")).toBe("La porte");
    expect(apercuDuRecit("## La taver")).toBe("");
    expect(apercuDuRecit("## La taverne\n\nLa porte")).toBe("La porte");
    expect(apercuDuRecit("La porte cède. Derrière")).toBe("La porte cède. Derrière");
  });

  it("ne transmet que ce qui change", () => {
    expect(morceauEntre("La", "La porte")).toEqual({ garde: 2, texte: " porte" });
    expect(morceauEntre("La", "La")).toBeNull();
  });

  it("« réduire les animations » : seulement les paragraphes finis", () => {
    expect(paragraphesFinis("La porte")).toBe("");
    expect(paragraphesFinis("La porte cède.\n\nDerrière")).toBe("La porte cède.");
  });
});
