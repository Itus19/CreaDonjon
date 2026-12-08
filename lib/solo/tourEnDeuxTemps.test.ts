import { describe, expect, it, vi } from "vitest";
import { enDeuxPromesses, lireEnDeuxTemps, reponseEnDeuxTemps, TYPE_EN_DEUX_TEMPS } from "./tourEnDeuxTemps";
import type { NarrationTourResponse } from "./types";

const RECIT: NarrationTourResponse = { narration: { text: "La porte cède.", npcReaction: null }, time: { day: 1, hour: 9, minute: 5 } };

/** Une promesse qu'on résout à la main : le récit « arrive » quand le test le décide. */
function enAttente<T>() {
  let resoudre!: (v: T) => void;
  let rejeter!: (e: unknown) => void;
  const promesse = new Promise<T>((ok, ko) => {
    resoudre = ok;
    rejeter = ko;
  });
  return { promesse, resoudre, rejeter };
}

describe("reponseEnDeuxTemps / lireEnDeuxTemps (V3.2-273)", () => {
  it("rend le tour AVANT que le récit soit prêt, puis le récit", async () => {
    const recit = enAttente<NarrationTourResponse>();
    const raconter = vi.fn(() => recit.promesse);
    const res = reponseEnDeuxTemps({ faits: ["Crochetage : 17 contre DD 15, réussi."] }, raconter);
    expect(res.headers.get("Content-Type")).toContain(TYPE_EN_DEUX_TEMPS);

    const tours: unknown[] = [];
    const lecture = lireEnDeuxTemps<{ faits: string[] }>(res, (t) => tours.push(t));
    // Le récit n'est pas encore là : le tour, si.
    await vi.waitFor(() => expect(tours).toEqual([{ faits: ["Crochetage : 17 contre DD 15, réussi."] }]));
    recit.resoudre(RECIT);
    await expect(lecture).resolves.toEqual(RECIT);
  });

  it("un récit qui échoue le dit sans casser le tour", async () => {
    const res = reponseEnDeuxTemps({ n: 1 }, () => Promise.reject(new Error("modèle injoignable")));
    const surTour = vi.fn();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const recit = await lireEnDeuxTemps(res, surTour);
    expect(surTour).toHaveBeenCalledWith({ n: 1 });
    expect(recit).toEqual({ narration: null, time: null, sansNarration: "echec" });
  });

  it("transmet la raison donnée par la narration (aucun fournisseur, quota…)", async () => {
    const res = reponseEnDeuxTemps({ n: 1 }, async () => ({ narration: null, time: null, sansNarration: "quota", sansNarrationDetail: "402" }));
    const recit = await lireEnDeuxTemps(res, () => {});
    expect(recit).toEqual({ narration: null, time: null, sansNarration: "quota", sansNarrationDetail: "402" });
  });

  it("une réponse JSON ordinaire (demande de jet posée) passe telle quelle, sans récit", async () => {
    const res = new Response(JSON.stringify({ pending: { kind: "skill_check" } }), { headers: { "Content-Type": "application/json" } });
    const surTour = vi.fn();
    await expect(lireEnDeuxTemps(res, surTour)).resolves.toBeNull();
    expect(surTour).toHaveBeenCalledWith({ pending: { kind: "skill_check" } });
  });

  it("une coupure après le tour rend un récit manqué ; avant le tour, une erreur", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const coupee = (texte: string) =>
      new Response(
        new ReadableStream({
          start(c) {
            if (texte) c.enqueue(new TextEncoder().encode(texte));
            c.close();
          },
        }),
        { headers: { "Content-Type": TYPE_EN_DEUX_TEMPS } },
      );
    const surTour = vi.fn();
    await expect(lireEnDeuxTemps(coupee('{"temps":"tour","tour":{"n":1}}\n'), surTour)).resolves.toEqual({ narration: null, time: null, sansNarration: "echec" });
    expect(surTour).toHaveBeenCalledOnce();
    await expect(lireEnDeuxTemps(coupee(""), () => {})).rejects.toThrow();
  });

  it("recolle une ligne coupée en plusieurs morceaux", async () => {
    const texte = `${JSON.stringify({ temps: "tour", tour: { n: 2 } })}\n${JSON.stringify({ temps: "recit", recit: RECIT })}\n`;
    const morceaux = [texte.slice(0, 7), texte.slice(7, 40), texte.slice(40)];
    const res = new Response(
      new ReadableStream({
        start(c) {
          for (const m of morceaux) c.enqueue(new TextEncoder().encode(m));
          c.close();
        },
      }),
      { headers: { "Content-Type": `${TYPE_EN_DEUX_TEMPS}; charset=utf-8` } },
    );
    const surTour = vi.fn();
    await expect(lireEnDeuxTemps(res, surTour)).resolves.toEqual(RECIT);
    expect(surTour).toHaveBeenCalledWith({ n: 2 });
  });
});

describe("enDeuxPromesses (V3.2-273)", () => {
  it("le tour se résout seul, le récit plus tard", async () => {
    const recit = enAttente<NarrationTourResponse>();
    const { tour, recit: plusTard } = await enDeuxPromesses<{ n: number }>(reponseEnDeuxTemps({ n: 3 }, () => recit.promesse));
    expect(tour).toEqual({ n: 3 });
    recit.resoudre(RECIT);
    await expect(plusTard).resolves.toEqual(RECIT);
  });

  it("une réponse vide rejette la promesse du tour", async () => {
    const vide = new Response(new ReadableStream({ start: (c) => c.close() }), { headers: { "Content-Type": TYPE_EN_DEUX_TEMPS } });
    await expect(enDeuxPromesses(vide)).rejects.toThrow();
  });
});
