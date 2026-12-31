# ☑ V4-266 — Un monde généré vit son histoire sans convergence (lignes directrices : Fable) · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Appliquer la conception de V4-265 : pour une carte générée, la convergence ne tourne pas, et le présent du monde est celui que l'histoire a produit.

**Lignes directrices** (Fable, 30 décembre ; `specs/histoire-du-monde.md` §34, ADR 0214 ; option A, sous réserve du choix de l'auteur).
1. **Compter d'abord**, sur Anteau, les événements de règlement des dix dernières années et les écrire ici : c'est ce que l'on retire.
2. Le drapeau `presentLibre` du monde abstrait, écrit à la création, jamais changé. Absent : rien ne change (test à l'octet près sur le journal d'Anteau).
3. Au présent libre : `convergence` est sautée, et `population`, `politique`, `guerres` ne lisent plus la fenêtre. Aucun autre taux ne bouge.
4. Le présent est l'état final de la simulation : maîtres, capitales, populations, peuples, fois. La carte du présent se dessine par `carteADate` à l'année du présent ; les pages du wiki naissent de ce présent.
5. Les sept invariants du §34.5, joués dans les deux modes ; le garde-fou du pire monde (trois essais déterministes, puis la convergence, et le dire).
6. Une carte importée ne reçoit jamais le drapeau.

**À faire.** Au minimum : un drapeau du monde abstrait (`presentLibre`), la couche `convergence` sautée, le présent écrit par l'histoire (maîtres, capitales, populations), la carte redessinée d'après lui, le banc de cohérence joué dans les deux modes.

**Critères d'acceptation**
- [x] Une carte importée garde exactement son histoire d'avant (même journal, test).
- [x] Une carte générée : aucun événement de règlement dans les dix dernières années, et les fourchettes du banc tenues.
- [x] La carte affichée montre les frontières de l'histoire.

**Dépend de.** V4-265 et le choix de l'auteur.

**Ce qui a été fait** (31 décembre 2026, sans migration ; l'écran « Nouvelle partie » essayé dans un navigateur sans base, pas de vraie partie)
- **Compté d'abord, sur Anteau** : 90 événements de règlement dans les dix dernières années d'une histoire de 300 ans (67 traités, 19 chutes d'États, 4 capitales déplacées), 11 à 2 000 ans (8 traités, 3 capitales).
- **Le drapeau** `presentLibre` : demandé par l'écran pour une carte générée, jamais lu dans un fichier. Absent, le journal et l'instantané d'Anteau sont identiques à l'octet près à ceux d'avant, à 300 et 2 000 ans.
- **Le présent** (`history/mondeDuPresent.ts`) : États, capitales, villes, populations, foi et ruines viennent de l'histoire ; les pages du wiki naissent de lui. Les terres et les routes restent celles de la carte.
- **La carte** : chaque cellule va au maître de la ville vivante la plus proche (`frontieres.ts`, partagé avec la carte d'une année passée). Qui joue ne voit que les ruines connues.
- **Les sept contrôles** (`sim/coherence/present.ts`), dans les deux modes. Trois bornes réglées sur dix cartes générées et dix graines d'Anteau : voir `specs/histoire-du-monde.md` §34.5. La plus nette : un monde libre a bien plus d'États que la carte générée (31 à 125, dont beaucoup de cités) ; on juge le morcellement, pas le double.
- **Le garde-fou** (`history/histoireDuMonde.ts`) : trois graines, puis la convergence ; l'écran le dit. Au réglage simple, aucun des dix mondes n'en a besoin ; avec tous les réglages vivants, deux sur dix demandent un second essai.
- **Le réglage** « Le monde d'aujourd'hui » : « Né de l'histoire » d'office, ou « Celui de la carte ».
- **Trois écarts à la conception**, notés au §34.6 : les guerres datées de la carte, le glissement des terres et l'immortalité des États de la carte s'arrêtent aussi.
- **Reste** : le sentier d'une ville née de l'histoire compte pour le voyage mais ne se dessine pas. Cent États font beaucoup de petites cités : c'est le taux de naissance des États qui le décide, et il ne bouge pas ici.
