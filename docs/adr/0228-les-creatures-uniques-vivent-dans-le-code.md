# ADR 0228 — Les tables des créatures uniques vivent dans le code

**État** : acceptée (31 décembre 2026), ticket V5-45.

**Contexte.** L'ADR 0221 veut que les listes des règles sans classes soient des données du ruleset de l'auteur. Les créatures uniques se composent d'une grammaire fermée : corps, matière, attaque, faiblesse, cran de danger.

**Options.** Des fiches de ruleset, comme les gabarits de V5-44 ; ou des tables dans `src/core/rules/creatureUnique.ts`.

**Décision.** Le code. Chaque pièce est liée à une brique que le moteur joue, et le critère « jouable sur mille graines » se vérifie sur les vraies tables dans `npm run test:core`. Une créature unique a une page qui dure : une fiche retirée du ruleset la laisserait sans bloc. Le contenu est original, sans texte d'un tiers.

**Conséquences.** Elles existent dans tous les jeux de règles, sans rien écrire dans un ruleset (règle 18). L'auteur ne retouche un chiffre que par un commit. Leur clé est leur recette ; leur page, leur clé et leur mort sont gardées dans la scène de la partie (`scene.uniques`), que l'annulation d'un tour défait.
