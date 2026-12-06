# ☑ V3.2-126 — Fouiller à portée, et la place des indices · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-plans-d-espace](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Deux fouilles : « ici » (environ 3 m autour du personnage, une minute) et « la pièce » (toute la surface, en un temps qui croît avec elle). Le classement d'intention les distingue (`intent.ts`).
- L'emplacement d'un indice dans la pièce se tire de la graine et de l'indice, sur un repère qui lui convient (« sous le comptoir », « derrière l'autel ») : rien de plus n'est stocké.
- Un indice ne se révèle que dans la zone fouillée, ou par la Perception passive s'il est en ligne de vue, à portée des sens et assez éclairé (`perception.ts`), ligne de vue et lumière par `planSight.ts`, V3.2-139).
- Une fouille vide et une fouille ratée disent pareil : « tu n'as rien trouvé ».

**Critères d'acceptation**
- [x] Un indice à 10 m n'est jamais trouvé par une fouille « ici ».
- [x] Un indice derrière un meuble qui bloque la vue n'est pas vu passivement.

**Dépend de.** V3.2-121, 125.

**Fait (5 décembre).** Le noyau est `src/core/rules/searchReach.ts` : `readSearchScope`, `withinSearch`, `searchMinutes` (une minute par 10 m²), `clueSpace`, `clueSpot` et `noticesPassively`. La Perception passive porte à 9 m, en ligne de vue (`planSight`, V3.2-139) ; la pénombre retire 5, sauf vision dans le noir. Dedans, la lumière ambiante a un cran de moins que dehors, et le jour entre par la porte.
- Une fouille sans précision vaut « ici ». Elle couvre toute la pièce quand la phrase nomme la pièce ou dit « partout » (`SEARCH_ROOM_WORDS_FR`, plus le nom de la pièce où l'on est). Les minutes de la fouille passent avant la narration.
- La fouille d'un lieu (`revealCluesFromCheck`) ne garde que les indices de la zone fouillée et dit leur repère (« près du comptoir »). Sans position connue, elle couvre tout le lieu, comme avant.
- À chaque tour hors combat, `placerDansLePlan` cherche ce que la Perception passive remarque, et l'écrit lié au tour (« Annuler ce tour » le défait). Un indice d'intrigue remarqué ainsi ouvre une quête, comme un indice trouvé en fouillant.
- Fouiller un lieu sans rien à portée dit maintenant « rien trouvé ». Avant, la réponse se taisait, ce qui trahissait qu'il n'y avait rien.

**Écarts.**
- Le repère d'un indice est tiré au hasard parmi les meubles intacts. Le texte de l'indice ne sert pas encore à choisir un repère qui lui convient.
- Ajouter une pièce au lieu peut ranger un indice pas encore découvert dans un autre espace.

**Coût.** Aucune lecture de plus par tour : les blocs texte du lieu viennent dans la lecture du plan. Il y a une lecture de plus pour une fouille de toute la pièce, qui doit mesurer sa durée. Quand la Perception passive remarque un indice, s'ajoutent la garde de MJ, les facettes déjà connues et une écriture.
