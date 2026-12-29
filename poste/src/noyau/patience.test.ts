import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { attendreLeServeur, LIMITE_MS, RETARD_MS } from "./patience";

const refuse = () => Promise.reject(new Error("fetch failed", { cause: new Error("connect ECONNREFUSED") }));
const apres = (ms: number, statut: number) => new Promise<number>((r) => setTimeout(() => r(statut), ms));

describe("attendre le serveur de l'app", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("attend une première page qui met 70 secondes, sans la redemander, et le dit", async () => {
    const auRetard = vi.fn();
    const demander = vi.fn().mockImplementationOnce(refuse).mockImplementation(() => apres(70_000, 200));
    const issue = attendreLeServeur({ demander, enVie: () => true, noter: vi.fn(), auRetard });
    await vi.advanceTimersByTimeAsync(RETARD_MS);
    expect(auRetard).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(70_000);
    expect(await issue).toBe("prete");
    expect(demander).toHaveBeenCalledTimes(2);
  });

  it("ne dit rien quand le serveur est prompt", async () => {
    const auRetard = vi.fn();
    expect(await attendreLeServeur({ demander: () => Promise.resolve(200), enVie: () => true, noter: vi.fn(), auRetard })).toBe("prete");
    await vi.advanceTimersByTimeAsync(RETARD_MS * 2);
    expect(auRetard).not.toHaveBeenCalled();
  });

  it("s'arrête aussitôt si le serveur est mort", async () => {
    expect(await attendreLeServeur({ demander: refuse, enVie: () => false, noter: vi.fn(), auRetard: vi.fn() })).toBe("arrete");
  });

  it("finit par renoncer, en ayant noté chaque raison une fois", async () => {
    const noter = vi.fn();
    const issue = attendreLeServeur({ demander: refuse, enVie: () => true, noter, auRetard: vi.fn() });
    await vi.advanceTimersByTimeAsync(LIMITE_MS + 1000);
    expect(await issue).toBe("trop-long");
    expect(noter).toHaveBeenCalledExactlyOnceWith("serveur, après 0 s : Error connect ECONNREFUSED");
  });
});
