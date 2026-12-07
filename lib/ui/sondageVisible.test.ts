import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sonderSiVisible, type DocumentVisible } from "./sondageVisible";

/** Un faux document : un état de visibilité et un seul écouteur. */
function fauxDocument(etat: DocumentVisibilityState) {
  const ecouteurs = new Set<() => void>();
  const doc = {
    visibilityState: etat,
    addEventListener: (_: string, f: () => void) => ecouteurs.add(f),
    removeEventListener: (_: string, f: () => void) => ecouteurs.delete(f),
  };
  return {
    doc: doc as unknown as DocumentVisible,
    changer(suivant: DocumentVisibilityState) {
      doc.visibilityState = suivant;
      ecouteurs.forEach((f) => f());
    },
    ecouteurs,
  };
}

describe("sonderSiVisible", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("sonde au rythme voulu tant que l'onglet est visible", () => {
    const { doc } = fauxDocument("visible");
    const lire = vi.fn();
    sonderSiVisible(lire, 4000, doc);
    vi.advanceTimersByTime(12000);
    expect(lire).toHaveBeenCalledTimes(3);
  });

  it("n'appelle rien onglet caché", () => {
    const { doc, changer } = fauxDocument("visible");
    const lire = vi.fn();
    sonderSiVisible(lire, 4000, doc);
    changer("hidden");
    vi.advanceTimersByTime(60000);
    expect(lire).not.toHaveBeenCalled();
  });

  it("ne démarre pas du tout si l'onglet est déjà caché", () => {
    const { doc } = fauxDocument("hidden");
    const lire = vi.fn();
    sonderSiVisible(lire, 4000, doc);
    vi.advanceTimersByTime(60000);
    expect(lire).not.toHaveBeenCalled();
  });

  it("relit une fois au retour, puis reprend le rythme", () => {
    const { doc, changer } = fauxDocument("hidden");
    const lire = vi.fn();
    sonderSiVisible(lire, 4000, doc);
    vi.advanceTimersByTime(60000);
    changer("visible");
    expect(lire).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(4000);
    expect(lire).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(8000);
    expect(lire).toHaveBeenCalledTimes(4);
  });

  it("à l'arrêt, retire l'écouteur et le minuteur", () => {
    const { doc, ecouteurs } = fauxDocument("visible");
    const lire = vi.fn();
    const arreter = sonderSiVisible(lire, 4000, doc);
    arreter();
    expect(ecouteurs.size).toBe(0);
    vi.advanceTimersByTime(60000);
    expect(lire).not.toHaveBeenCalled();
  });
});
