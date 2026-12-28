/** V4-218 — les gestes qui prennent une substance (`premiereTournure`), et les autres noms qu'on lui donne. Sans accents. */
export const PRISES_FR = {
  smoked: ["je fume", "je refume", "j'allume une pipe", "j'allume ma pipe", "je tire sur"],
  chewed: ["je mache", "je machonne", "je chique"],
  snorted: ["je prise", "je sniffe", "je renifle"],
  applied: ["je me frotte avec", "je m'enduis", "je me passe"],
  drunk: ["je bois", "je rebois", "j'infuse"],
  eaten: ["je mange", "j'avale", "je gobe", "je croque"],
  dose: ["je prends une dose", "je reprends une dose", "je prends ma dose", "je consomme", "je me drogue avec"],
} as const;

export const SUBSTANCES_FR: Readonly<Record<string, readonly string[]>> = {
  hemp: ["cannabis", "herbe a fumer"],
  henbane: ["jusquiame noire"],
  fly_agaric: ["amanite"],
  coca_leaf: ["coca", "feuilles de coca", "feuille a macher", "feuilles a macher"],
  betel_quid: ["betel"],
  kola_nut: ["kola"],
  toad_venom: ["venin de crapaud"],
  cantharides: ["cantharide"],
  dream_fish: ["saupe"],
  hashish: ["haschich"],
  spirits: ["eaux-de-vie", "gnole"],
  green_liquor: ["absinthe"],
  spirit_brew: ["breuvage des esprits"],
  shadow_ink: ["encre d'ombre"],
  blood_ember: ["braise de sang"],
  life_dew: ["rosee de vie"],
  storm_shard: ["eclat d'orage"],
  drunk_light: ["lumiere bue"],
  love_philter: ["philtre d'amour"],
};
