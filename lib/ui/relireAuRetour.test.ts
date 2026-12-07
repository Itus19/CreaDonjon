import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { relireAuRetour, type DocumentVisible } from "./relireAuRetour";

/** Un faux document : un état de visibilité et ses écouteurs. */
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

describe("relireAuRetour", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("n'appelle rien tant qu'on ne quitte pas l'onglet, même une minute entière", () => {
    const { doc } = fauxDocument("visible");
    const lire = vi.fn();
    relireAuRetour(lire, doc);
    vi.advanceTimersByTime(60000);
    expect(lire).not.toHaveBeenCalled();
  });

  it("n'appelle rien onglet caché", () => {
    const { doc, changer } = fauxDocument("visible");
    const lire = vi.fn();
    relireAuRetour(lire, doc);
    changer("hidden");
    vi.advanceTimersByTime(60000);
    expect(lire).not.toHaveBeenCalled();
  });

  it("relit une fois à chaque retour sur l'onglet, sans reprendre de rythme", () => {
    const { doc, changer } = fauxDocument("hidden");
    const lire = vi.fn();
    relireAuRetour(lire, doc);
    changer("visible");
    expect(lire).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60000);
    expect(lire).toHaveBeenCalledTimes(1);
    changer("hidden");
    changer("visible");
    expect(lire).toHaveBeenCalledTimes(2);
  });

  it("arrêter retire l'écouteur", () => {
    const { doc, changer, ecouteurs } = fauxDocument("visible");
    const lire = vi.fn();
    const arreter = relireAuRetour(lire, doc);
    arreter();
    expect(ecouteurs.size).toBe(0);
    changer("hidden");
    changer("visible");
    expect(lire).not.toHaveBeenCalled();
  });
});
