# ☐ V3.2-190 — L'économie : production, commerce par les routes, trésors, âges d'or et crises · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** La richesse d'une ville est figée et ne dépend de rien. Le commerce, l'impôt et les crises n'existent pas, alors qu'ils décident de la montée et de la chute des États.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- Import Azgaar : les biens et leurs rendements par biome quand la carte les donne ; sinon une table par biome dans le noyau.
- `sim/economie.ts` : production, volume d'échange par lien (modèle gravitaire), coupé par la guerre et l'embargo ; richesse des villes ; trésor des États (impôt, armée).
- Événements « âge d'or » et « crise » quand la richesse d'un État s'écarte nettement de sa moyenne du siècle.
- La richesse du présent est rendue dans la chronique (bloc `settlement`, `wealth`).

**Lignes directrices (Fable, 7 décembre).** Règles communes : spec §12.

*État ajouté.* Par ville : `richesse` (indice, 1 = une ville normale de sa taille). Par lien : rien de stocké, le volume se recalcule. Par État : `tresor` (années de recette), `richesseMoyenne` (moyenne glissante), `ere` (âge d'or ou crise en cours, et depuis quand).

*Ce que la carte donne.* L'export d'Anteau porte des biens (`pack.goods`, 71), la production et le trésor de chaque ville, l'impôt de chaque État, des marchés. Seuls **les rendements par biome** entrent dans le monde abstrait (un indice de productivité par ville, facultatif) ; la production, les trésors et les prix de la carte sont un présent que la simulation n'a pas à reproduire. Sans biens : table par biome dans le noyau (forêt tempérée et prairie 1 ; marais et taïga 0,8 ; savane 0,7 ; déserts et toundra 0,5 ; côte +0,1 ; fleuve +0,1).

*Le commerce.* Volume d'un lien, recalculé chaque année : `V = √(pop_i × pop_j) / (1 + distance / 80 km) × ouverture`, où `ouverture` vaut 0 entre deux États en guerre l'un contre l'autre, 0,5 si l'un des deux est en guerre ailleurs, 0,5 pour un lien de mer dont un port est abîmé, 1 sinon ; une relation hostile (sous −0,5) la divise par deux (l'embargo).

*La richesse.* Revenu d'une ville par tête : `productivité × indice de récolte + 0,3 × Σ V / pop`, rapporté au revenu médian du monde l'année de départ ; puis `richesse ← 0,9 × richesse + 0,1 × revenu`. Les pertes de V3.2-188 (`perteRichesse`) et le pillage (V3.2-191) s'en retirent d'un coup.

*La nourriture voyage.* Cette couche **remplace** `secourir` de V3.2-187 : le surplus d'une ville ne va qu'aux villes reliées par un lien ouvert, au prorata de `V`. C'est ce qui rend vrai le critère « famine quand les réserves **et le commerce** manquent » : une ville assiégée ou sous embargo n'est plus secourue. `ouverture au commerce` d'une ville (moyenne de ses liens, pondérée par `V`) entre dans le plafond de population de V3.2-189.

*Le trésor.* Chaque année : `+ 1` (une année de recette, proportionnelle à `Σ richesse × pop` de ses villes, mais comptée en années de recette), `− coût de l'armée` (0,6 en paix, 1,3 en guerre : V3.2-191 le fixe), `− 0,2` par crise (famine ou épidémie dans plus d'un quart de ses villes). Borné à [−2, 10]. Sous zéro : stabilité −0,03 par an (appliqué par V3.2-191, qui lit `tresor`).

*Âges d'or et crises.* `richesseMoyenne ← richesseMoyenne + (richesse de l'État − richesseMoyenne) / 100`. Un âge d'or commence quand la richesse de l'État dépasse 1,25 fois cette moyenne dix ans de suite, finit quand elle repasse dessous ; une crise, sous 0,75. Un seul événement à la fin (§12.2), avec sa cause : la paix, une route rouverte, une ville prise ; ou la guerre, l'embargo, la famine.

*Le présent.* `settlement.wealth` de chaque ville sort de `richesse` au présent, par seuils sur l'indice (les mêmes cinq niveaux qu'aujourd'hui). `wealthOf(population)` de l'import reste le repli d'un monde sans histoire.

*Pièges.* Ne pas faire dépendre le revenu de référence d'une valeur recalculée chaque année (tout le monde serait toujours « normal ») : la référence est figée au départ. Ne pas stocker le volume des liens. Le commerce ne crée pas de population : il relève seulement le plafond.

*Tests.* Ceux du ticket, plus : deux villes reliées et en paix sont plus riches que les mêmes isolées ; une ville sous embargo n'est pas secourue et connaît la famine là où la même ville en paix ne la connaît pas ; l'âge d'or s'écrit une fois.

*Aperçu.* Richesse moyenne, trésor moyen, âges d'or et crises, par siècle.

**Sous-tâches Haiku** : rien

**Critères d'acceptation**
- [ ] Une guerre coupe le commerce entre les deux camps et fait baisser leur richesse (test).
- [ ] Un trésor vide fait baisser la stabilité (test).
- [ ] La richesse du présent d'une ville sort de la simulation, pas d'une constante (test).

**Dépend de.** V3.2-189.

**Ce qui a été fait** (à remplir à la clôture).
