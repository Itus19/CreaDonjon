# 0157 — L'objet qui lance un sort, l'harmonisation lisible, l'objet qui reçoit une base ou un sort

**Statut** : proposée (V4-59, 10 décembre 2026)

## Contexte

Le SRD compte 262 objets magiques : 65 lancent un sort, 49 ont des charges, 23 réservent leur harmonisation à des classes. Aucune de ces choses n'était lue par le moteur : `charges` était un texte, `attunement_restriction` aussi, et `item_properties` portait ses propres `damage` et `save`, un quatrième vocabulaire d'effet. Une arme +1 du SRD 2024 est une seule fiche (« Arme +1, +2 ou +3 ») qui vaut pour n'importe quelle arme, et le Parchemin de sort une seule fiche qui vaut pour n'importe quel sort. L'auteur a choisi le 10 décembre l'esquisse A de la fiche (puces, « Ce qu'il lance » en tableau soigné, une carte par effet).

## Décision

1. **« Lance un sort » est une activation**, avec les briques qui existent : son coût dit la source (`resources` : les charges du bloc `resources` de l'objet ; `consume_item` : usage unique ; une ressource `dawn` de maximum 1 : une fois par aube), son effet est `cast_spell`. L'effet gagne des champs facultatifs, sans changer de version : `level` (le niveau du sort lancé, en formule qui lit `amount` : une charge de plus par niveau), `dc` et `attack_bonus` (des nombres fixes, en formules qui lisent `spell.level`), `on_class_list` (le sort doit être sur la liste d'une classe du personnage), `too_high_check` (le DD du test de caractéristique d'incantation quand le sort dépasse ce que le personnage sait lancer). Absents : le DD et l'attaque du personnage, aucune condition.
2. **Le sort inscrit** : la clé réservée `@inscribed` dans `cast_spell.spell` désigne le sort que porte la ligne d'inventaire (`spell`). Le Parchemin de sort reste une seule fiche ; son tableau (DD 13 à 19, attaque +5 à +11) est une formule du SRD que la fiche affiche niveau par niveau.
3. **L'objet qui reçoit** : `item_properties.receives` (`weapon`, `armor`, `spell`) dit ce que la fiche reçoit quand on l'obtient. La ligne d'inventaire garde l'objet de base dans `ref` (l'épée longue) et la fiche magique dans `magic` (Arme +1) : toutes les lectures d'arme et d'armure restent inchangées. Le parchemin garde sa fiche dans `ref` et le sort dans `spell`.
4. **Les bonus d'objet sont des modificateurs** (bloc `modifiers` de l'objet), comptés quand l'objet est actif (porté, et lié s'il le demande). La nouvelle condition `when.this_item` limite un bonus d'attaque ou de dégâts aux jets faits avec cet objet (Arme +1).
5. **L'harmonisation est lisible** : `item_properties.attunement_by` (`classes`, des clés de classe ; `spellcaster`), lu à la liaison et au lancer. Le texte `attunement_restriction` reste le libellé ; une restriction que le moteur ne sait pas juger (« Nain ou créature liée à une Ceinture naine ») reste du texte et ne bloque rien.
6. `item_properties.damage` et `save` restent, seulement pour les sept pièces d'équipement d'aventure qu'on jette ou qu'on pose (Acide, Feu grégeois, Eau bénite, Poison, Chausse-trappes, Piège à mâchoires, Billes) : le moteur ne les joue pas encore, et les passer en activation attend le geste « lancer ou poser un objet » (V4-132). Aucun objet magique ne s'en sert. Le bloc `charges` (texte, jamais écrit par l'import) cède la place au bloc `resources`.

## Conséquences

- Le lancer depuis un objet passe par le même chemin que les sorts du personnage, en solo (`castSoloSpell`) comme à la table (`resolveTargetedRoll`) : seuls le paiement (charges, objet consommé) et les nombres (DD, attaque) changent. Le test de niveau trop haut est lancé par le serveur (règle 8).
- Exceptions à « aucun champ pour une seule fiche » : `spell` de la ligne d'inventaire, `on_class_list` et `too_high_check` ne servent qu'au Parchemin de sort (une fiche au SRD 2024, onze au SRD 2014) ; le ticket l'exige, et l'Utilisation d'objets magiques du Voleur s'y branchera.
- Les écrans (esquisse B choisie le 10 décembre) : l'objet entre au sac tel quel, une puce « Choisir le sort » (ou l'arme, l'armure) sur sa ligne remplit `spell` ou `magic` ; à la table, un groupe « Objets » à part, un bouton direct pour un seul sort à un seul niveau, sinon un menu « Lancer… ».
- L'éditeur de V4-63 devra saisir ces champs ; l'ancien formulaire d'objet maison (`CreateHomebrewWeaponForm`) n'en écrit aucun.
