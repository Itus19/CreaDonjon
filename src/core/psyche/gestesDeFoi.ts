import { GESTES_DE_FOI_FR } from "@/src/i18n/foiFr";
import { lecteurDeGestes } from "./gestesDuTour";

/** V5-34 — le rite et les actes de foi que la phrase annonce, par le même lecteur prudent que les autres gestes : « je prie le garde de me laisser passer » n'en est pas un. Module PUR. */
const lire = lecteurDeGestes(GESTES_DE_FOI_FR);
export const gestesDeFoiDansLaPhrase = (phrase: string) => lire(phrase).map((g) => g.geste);
