import { describe, expect, it } from "vitest";
import { attaqueOfferte, attaqueOfferteJouee, ONCE_ATTAQUE_OFFERTE } from "./attaqueOfferte";

describe("une attaque offerte par une activation (V4-197, Prêtre de guerre)", () => {
  it("vaut pour ce tour, une fois", () => {
    const once = { [ONCE_ATTAQUE_OFFERTE]: "2:1" };
    expect(attaqueOfferte(once, "2:1")).toBe(true);
    expect(attaqueOfferte(once, "3:1")).toBe(false);
    const apres = attaqueOfferteJouee(once, "2:1");
    expect(attaqueOfferte(apres, "2:1")).toBe(false);
    expect(attaqueOfferteJouee({}, "2:1")).toEqual({});
  });
});
