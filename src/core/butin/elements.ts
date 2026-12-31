/** Les dix éléments des règles sans classes ; des étiquettes, tant que la grammaire des sorts n'est pas codée. */
export const ELEMENTS = ["fire", "water", "air", "earth", "light", "shadow", "life", "mind", "space", "time"] as const;
export type Element = (typeof ELEMENTS)[number];

/** Les douze intentions de la même grammaire (`specs/regles-sans-classes.md`). */
export const INTENTIONS = ["harm", "heal", "protect", "hinder", "move", "perceive", "deceive", "compel", "transform", "create", "undo", "strengthen"] as const;
export type Intention = (typeof INTENTIONS)[number];
