# 0174 — L'objet jeté ou posé est une activation de sa fiche, jouable tant qu'il est dans le sac

**Statut** : proposée (V4-132, 13 décembre 2026)

## Contexte

L'ADR 0157 (point 6) avait laissé `item_properties.damage` et `save` aux sept pièces d'équipement d'aventure qu'on jette ou qu'on pose (Acide, Feu grégeois, Eau bénite, Poison, Chausse-trappes, Billes, Piège à mâchoires). C'était un quatrième vocabulaire d'effet, que le moteur ne jouait pas. `activateFeature` ne jouait qu'une règle que le personnage possède (aptitude, sort connu, jeton).

## Décision

1. **Chaque pièce porte une activation** (`data/srd/objets-2024.json`, lu par l'import pour les objets ordinaires du SRD 5.2.1 comme pour les objets magiques). Son coût consomme l'objet lui-même (`consume_item`). Une fiole se lance en remplaçant une attaque (`attack`) : JS de Dextérité contre 8 + Dextérité + maîtrise, comme le dit le SRD 2024 (il n'y a plus de jet d'attaque). Le poison est un effet posé sur soi (`damage.weapon` +1d4 de poison, qui tombe aux premiers dégâts infligés). Les objets posés se convoquent eux-mêmes en objet de sort (`summon` de leur propre clé) et portent une zone qui dure ancrée sur lui (V4-108), comme la Toile d'araignée.
2. **Tenir l'objet suffit** : `activateFeature` joue l'activation d'une fiche absente des aptitudes quand une ligne du sac la porte (`ref`, sans fiche magique posée dessus) et que l'activation la consomme (`estObjetJete`). Un sort lancé par un objet garde son propre chemin (`objetsQuiLancent`).
3. **« Vitesse 0 jusqu'au début de son prochain tour »** est une marque, `immobilise`, lue par `vitesseRalentie` et retirée au début du tour de son porteur (`expiredMasteryMarkers`). Le piège à mâchoires ajoute `pris-au-piege` (Vitesse 0), que le test de la zone (`escape`, Force (Athlétisme) DD 13) retire. Le coup du piège porte `springs` : raté, il range `zone.sprung` dans l'effet, et le piège refermé ne prend plus personne (la libération reste offerte) ; une créature à portée de main le retend d'une action quand il ne retient plus personne (`retensionsPossibles`).
4. `item_properties.damage` et `save` sortent du schéma. Le schéma n'est pas strict : une ancienne fiche qui les porte se relit, et ces champs sont ignorés.

## Conséquences

- En solo, la phrase suffit (`objetJeteSolo`). Le tour des PNJ joue enfin les zones posées sur le plan : un PNJ qui a bougé les traverse (`zonesAuPasDesPnj`), après son tour, puisque ses places sont calculées en mémoire et écrites à la fin.
- Les fiches du SRD 5.1 perdent leurs dégâts affichés (« Dégâts », « Jet de sauvegarde ») ; leur description les dit encore. Les jouer demanderait le même fichier pour l'édition 2014.
- « En feu » accorde par son jeton « Éteindre les flammes » (une action, À terre) ; la libération d'une zone gagne `escape.fail_damage` (le dégât d'un test raté, Piège à mâchoires). En solo, un PNJ en feu brûle au début de son tour puis s'éteint, et un PNJ pris tente de se libérer quand sa cible n'est pas à sa portée.
- Limites de la première version : ramasser des chausse-trappes ou des billes se jouait à la main, et le poison tombait aux premiers dégâts infligés (comblés aux quatrième et cinquième tours, ci-dessous).


**Amendement (15 décembre, quatrième tour)** : le poison n'est plus une activation d'objet. Il suit le modèle des afflictions de V4-94 (`afflictions.ts` : `enduire`, `coupEnduit`), en solo comme à la table : la dose s'enduit sur une arme tenue (trois projectiles pour une arme à munitions) et part au coup qui blesse. Six fiches gardent donc une activation.

**Amendement (15 décembre, cinquième tour)** : un objet posé se ramasse (une action, à portée de main, quand il ne retient personne) ; l'effet prend fin par l'événement `ended` (comme une dissipation), ce qui retire son jeton, et l'objet revient au sac d'un PJ. En solo, le moteur des PNJ joue la zone au pas même du PNJ (`coupsDuPasEnMemoire`) : les jets se lancent et les suites (zone datée, piège refermé) s'écrivent tout de suite, mais dégâts et états restent en mémoire avec les siens ; un coup qui met la Vitesse à 0 l'arrête au point d'entrée.

**Amendement (16 décembre, sixième tour)** : les fiches du SRD 5.1 portent leurs règles de 2014, écrites à part (`data/srd/objets-2014.json`) plutôt que dérivées de celles de 2024 : une fiole s'y lance par un jet d'attaque (l'effet `attack`, tranché contre la CA de la ligne, que `activateFeature` lit dès qu'une activation attaque). Le moteur reconnaît un même objet dans les deux éditions par `objetCommun` (la clé de 2024) ; ce qui diffère vient des données, sauf s'éteindre (`extinctionDe` : À terre en 2024, test de Dextérité DD 10 en 2014).

**Amendement (16 décembre, septième tour)** : la dispense de jet « à la moitié de sa Vitesse » (chausse-trappes et billes de 2014) est une propriété du coup de zone (`half_speed_safe`), pas de l'objet ; le pas qui la déclenche est un pas prudent qui coûte double, choisi à la table par une pastille de la capsule du tour (esquisse A) et envoyé avec le pas (`prudent`). Le moteur ne devine pas l'intention d'une personne qui joue : le personnage le dit (« prudemment »). Un PNJ du solo va prudemment quand tout son tour tient dans la moitié de sa Vitesse (`vaPrudemment`), puisque cela ne lui coûte rien (huitième tour).
