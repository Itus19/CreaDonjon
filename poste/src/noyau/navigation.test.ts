import { describe, expect, it } from "vitest";
import { destination, origineDeLaMachine, permissionAccordee } from "./navigation";

const LOCALE = "http://127.0.0.1:41730";
const MACHINE = "http://solo.localhost:41730";

describe("où s'ouvre une adresse (V4-5)", () => {
  it.each([
    [`${LOCALE}/m/faerun`, "app"],
    [`${MACHINE}/auth/poste`, "app"],
    ["http://solo.localhost:1/", "navigateur"],
    ["http://127.0.0.1:1234/v1", "navigateur"],
    ["http://127.0.0.1.exemple.fr:41730/", "navigateur"],
    ["https://crea-donjon.vercel.app/partage/x", "navigateur"],
    ["mailto:a@b.fr", "navigateur"],
    ["file:///C:/Windows/System32/calc.exe", "refus"],
    ["javascript:alert(1)", "refus"],
    ["data:text/html;charset=utf-8;base64,PGE+", "refus"],
    ["ms-settings:privacy", "refus"],
    ["pas une adresse", "refus"],
  ])("%s → %s", (adresse, attendu) => expect(destination(adresse, [LOCALE, MACHINE])).toBe(attendu));

  it("la machine est le même serveur sous un autre nom", () => expect(origineDeLaMachine(LOCALE)).toBe(MACHINE));

  it("n'accorde ni caméra, ni micro, ni position", () => {
    expect(permissionAccordee("clipboard-sanitized-write")).toBe(true);
    for (const p of ["media", "geolocation", "notifications", "openExternal", "clipboard-read"]) expect(permissionAccordee(p)).toBe(false);
  });
});
