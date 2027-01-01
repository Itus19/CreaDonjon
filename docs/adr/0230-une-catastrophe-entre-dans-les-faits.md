# ADR 0230 — Une catastrophe lancée par le personnage entre dans les faits de la simulation

**État** : acceptée (1er janvier 2027), ticket V5-41. Complète l'ADR 0182.

**Contexte.** L'ADR 0182 ferme la liste des faits du personnage que l'histoire reprend. Un sort composé peut maintenant couvrir une ville entière (rayon de 150 m et plus), et aucun de ces faits ne disait « des milliers de personnes sont mortes ».

**Options.** Écrire la nouvelle population sur la page de la ville ; ou ajouter un genre de fait, `catastrophe`, dont la force est la part des morts.

**Décision.** Le genre de fait. L'histoire l'applique au pas annuel comme ses propres fléaux (`tuer`), avec les réserves détruites et le régime ébranlé, qui existaient déjà. En attendant ce pas, la scène garde le sinistre (`scene.catastrophes`) et une fonction pure en déduit la population : aucun nombre dérivé n'est stocké (règle 16).

**Conséquences.** Annuler le tour reprend la catastrophe avec la scène ; les pages des morts et des lieux, relevées au journal, reviennent aussi. La frise la date. Ni le fait ni la scène ne partent tels quels à l'écran.
