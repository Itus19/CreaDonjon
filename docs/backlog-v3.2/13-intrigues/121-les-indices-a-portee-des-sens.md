# ☑ V3.2-121 — Les indices à portée des sens · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [13-intrigues](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

Retour de l'auteur (29 novembre) : un indice ne doit jamais se dévoiler hors de portée des sens. Une fouille dans une taverne ne révèle pas ce qui se passe dans la rue ou ailleurs en ville. Idée de l'auteur : un indice dont le lieu n'a pas encore de page attend en silence, et se range dans la page du lieu quand on y arrive.

- La remontée de V3.2-109 (écart) est retirée : une fouille sans cible fouille le lieu où l'on est, et lui seul.
- Un indice ne va plus jamais sur la page de la ville.
- Un indice de lieu peut nommer la personne près de qui il se trouve (`of` dans le gabarit) : son logis (`located_in`), son travail (`works_at`), sa rue. Les sept indices « maison » et « rue » du catalogue la nomment.
- À la pose : la page de la personne, ou celle de son logis ou de son travail s'ils sont connus. Sinon, l'indice attend dans l'intrigue, sans rien stocker de plus : les indices des étapes ouvertes se relisent du gabarit (`openedClues`, règle 16).
- À l'arrivée dans un lieu de la ville (`setScene`), les indices en attente qui lui conviennent s'y posent en paragraphe dissimulé (`cluesOnArrival`) :
  - le logis ou le travail de la personne, et aucun autre ;
  - une taverne, un temple, un marché pour un indice de ce type ;
  - pour une rue près d'une personne, sa rue ou une rue du même quartier ; sans quartier connu, n'importe quelle rue.
- Le genre du lieu se lit dans son type d'infobox ou son nom (« Rue des Tanneurs », « Maison de Garin », `outdoorKindOf`). L'intrigue note où chaque indice a été posé (`placedClues`), pour ne le poser qu'une fois.

**Critères d'acceptation**
- [x] Tests : une fouille depuis un lieu ne révèle pas l'indice d'un autre lieu ; un indice de logis ne se pose que chez la bonne personne ; une rue d'un autre quartier ne reçoit pas l'indice ; un indice posé ne l'est qu'une fois.
- [x] Aucune migration : `placedClues` est un champ facultatif du bloc `intrigue`.

**Coût.** À chaque arrivée dans une ville, les blocs `intrigue` du monde (une lecture). S'il reste des indices en attente, les liens du monde, le nom et l'infobox du lieu, puis une écriture par page.

**Limite.** Un indice dont aucun lieu correspondant n'apparaît jamais reste en attente, et l'intrigue suit son cours.
