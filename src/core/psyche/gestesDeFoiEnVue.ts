import { GESTES_DE_FOI_EN_VUE_FR, type GesteDeFoiEnVue } from "@/src/i18n/foiEnVueFr";
import { gestesDeFoiDansLaPhrase } from "./gestesDeFoi";
import { lecteurDeGestes } from "./gestesDuTour";

const lire = lecteurDeGestes(GESTES_DE_FOI_EN_VUE_FR);
const EN_SECRET = /\ben (?:secret|cachette|silence)\b|[àa] l'abri des regards|[àa] l'[ée]cart|\bdiscr[èe]tement\b|sans (?:me faire voir|[êe]tre vue?|qu'on me voie)/i;

/** V5-80 — ce que la phrase laisse voir de sa foi : la dire, en montrer ou en cacher le signe, prier devant tout le monde (`rite`) ou en cachette. Module PUR. */
export function gestesDeFoiEnVue(phrase: string): (GesteDeFoiEnVue | "rite")[] {
  const prie = gestesDeFoiDansLaPhrase(phrase).some((g) => g === "rite" || g === "blood_gift");
  return [...lire(phrase).map((g) => g.geste), ...(prie ? [EN_SECRET.test(phrase) ? ("pray_in_secret" as const) : ("rite" as const)] : [])];
}
