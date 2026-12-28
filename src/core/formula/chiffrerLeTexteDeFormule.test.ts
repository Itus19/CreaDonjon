import { describe, expect, it } from "vitest";
import { chiffrerLeTexteDeFormule } from "./inspect";

describe("chiffrerLeTexteDeFormule (V4-166)", () => {
  it("met le modificateur d'incantation à la place de sa référence", () => {
    expect(chiffrerLeTexteDeFormule("2d8 + {spell_mod}", { spell_mod: 3 })).toBe("2d8 + 3");
    expect(chiffrerLeTexteDeFormule("2d8+{spell_mod}", { spell_mod: -1 })).toBe("2d8 - 1");
    expect(chiffrerLeTexteDeFormule("2d8 + {spell_mod}", { spell_mod: 0 })).toBe("2d8");
    expect(chiffrerLeTexteDeFormule("{slot.level} * 10", { "slot.level": 2 })).toBe("2 * 10");
  });

  it("laisse une référence inconnue et une formule sans référence telles quelles", () => {
    expect(chiffrerLeTexteDeFormule("1d8 + {autre}", { spell_mod: 3 })).toBe("1d8 + {autre}");
    expect(chiffrerLeTexteDeFormule("8d6", {})).toBe("8d6");
  });
});
