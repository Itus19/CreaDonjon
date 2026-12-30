# ☐ V4-282 — Concevoir l'envers de la loi : ce qui est interdit existe quand même, et se trouve · `L` · sans modèle IA · Modèle conseillé : Fable

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demande de l'auteur (30 décembre), ses « lieux de résistance » : ce n'est pas parce qu'une loi l'interdit que cela n'existe pas. Là où la drogue est interdite on en trouve par contact ; de même pour la prostitution, une minorité, un culte. Le moteur le fait déjà par morceaux : le marché noir d'une denrée (V4-88), les lieux du vice interdits que seuls certains indiquent (V4-217), les façades d'une personne qui vit autre chose que ce qu'elle montre (`specs/vie-du-monde.md`), la « résistance cachée » d'une ville conquise (§15), la compagnie de l'ombre (§27), les événements cachés sous un régime dur. Chaque morceau a sa règle. Une fois le ticket fait, **une seule règle** vaut pour tout interdit.

**Le principe.** Une loi ne supprime pas une pratique : elle en change le prix, le lieu, le risque et les gens qui la tiennent. Pour chaque interdit du moteur (denrée, substance, vice, culte, courant religieux, magie (son statut légal est dans la table des droits de V4-276), coutume, union, façon d'aimer, livre ou savoir, opposition au pouvoir, appartenance à un peuple, fuite d'une servitude), la conception dit :
- **Combien il en reste** : d'après ce que les gens veulent vraiment (les valeurs, pas la loi), l'emprise réelle du pouvoir, sa corruption, le zèle de la garde (V4-47). Un interdit que personne ne soutient ne tient que sur le papier ; un interdit que la société approuve tient sans garde.
- **Où cela vit** : par degrés, du plus ouvert au plus caché. Toléré au grand jour (la garde ferme les yeux) ; un quartier ou une rue où c'est su ; un lieu à double usage (l'arrière-salle, le bain, l'étuve, la confrérie pieuse qui est autre chose) ; un réseau de personnes sans lieu ; le for intérieur (on croit, on aime, on est, et on se tait).
- **Les refuges** : un quartier réservé ou une cité franche ; l'asile d'un temple ; la frontière qu'on passe ; la montagne, le marais ou la forêt où le pouvoir ne monte pas ; le village de fugitifs ; le navire ; la ville voisine où c'est permis, et les voyages qu'on y fait.
- **Comment on y entre** : par contact (qui connaît qui), par renom auprès du groupe, par un signe (un mot, un vêtement, un geste : les motifs de V4-269), par une compétence, par hasard. Un degré de confiance à gagner, et ce qui le fait perdre. Le personnage qui est lui-même du groupe y entre autrement que l'étranger.
- **Ce que cela coûte et rapporte** : le prix plus haut, la violence de qui tient le commerce quand aucun juge ne peut régler un litige, la qualité incertaine, le chantage, la délation ; et pour le pouvoir : la garde qu'on paie, la corruption qui s'installe.
- **Qui protège et qui dénonce** : des groupes (V4-276) ont intérêt à couvrir, d'autres à livrer ; une rafle, un procès, une purge (§24) sont des faits au journal avec leur cause ; un régime qui desserre la loi fait sortir au jour ce qui était caché, un régime qui la serre le fait rentrer.
- **Dans l'histoire** : ce qui a survécu caché peut revenir (un culte, une langue, une coutume), et un refuge peut devenir une ville, une bande ou un État.
- **En jeu** : chercher, être introduit, être mis à l'épreuve, fréquenter, protéger ou trahir ; le savoir qu'on en tire se vend (V4-275) ; le risque se lit sur la loi du lieu (V4-47). Rien de tout cela n'est montré à qui n'y est pas entré (règles 5 et 11).

**À lire.** James C. Scott (*La Domination et les arts de la résistance* : le texte caché des dominés ; *Zomia* : les montagnes où l'on fuit l'État) ; le marronnage et les villages de fugitifs ; Kuran (ce qu'on pense et qu'on tait) ; l'histoire des prohibitions (l'interdit monte le prix et la violence, baisse peu l'usage : à vérifier, Miron) ; l'histoire des cultes cachés, des quartiers réservés et des lieux de rencontre clandestins. **Jeux** : Caves of Qud et Dwarf Fortress (cultes et sociétés secrètes, vampires cachés), Crusader Kings 3 (secrets, foi cachée), Cultist Simulator, Disco Elysium pour le ton.

**Règles communes** ([contexte](00-contexte.md), « Cohérence entre les conceptions »). Aucun axe de mœurs nouveau : on lit les valeurs de V4-269 et les groupes de V4-276. Tout naît de l'histoire, avec une cause au journal, jamais d'un tirage seul. Chaque effet porte sa source vérifiée ou la mention « choix maison » ; les références ci-dessus sont citées de mémoire. Aucune couche nouvelle (V4-261) ; rien de stocké qui se recalcule (règle 16) ; la conception chiffre ce qu'elle ajoute à l'instantané. Les contenus durs suivent les réglages de la partie. Adultes seulement pour tout ce qui touche à l'intime (V4-49).

**À rendre.** Une section de spec, le catalogue fermé avec ses causes, ses effets et ses fins, ce que le personnage en voit et peut en faire, et le découpage du code en tickets (ils prennent les numéros libres à ce moment-là et attendent le banc V4-262).

**Critères d'acceptation**
- [x] Une règle unique donne, pour tout interdit, ce qu'il en reste, où cela vit, comment on y entre et ce que l'on risque.
- [x] Les morceaux existants (marché noir, lieux du vice, façades, résistance cachée, compagnie de l'ombre) sont repris par cette règle, pas doublés.
- [x] Trois cas décrits de bout en bout : une substance interdite, une minorité persécutée, un culte proscrit ; et un refuge qui devient un lieu du monde.
- [x] Ce qui est caché n'est jamais envoyé à qui ne l'a pas découvert.
- [x] Chaque effet porte sa source ou « choix maison » ; aucune couche nouvelle.

**Dépend de.** V4-269, V4-276. À lire avec V4-275 et V4-273.

**Ce qui a été fait** (30 décembre, Fable ; le ticket se ferme quand l'auteur a validé).
- `specs/societes.md` §6 : treize genres d'interdit, chacun lu là où sa loi existe ; une fonction déduite `enversDe` (la demande d'après les valeurs, le soutien des groupes, le zèle de la garde) qui donne le reste, l'un des cinq degrés de l'ombre, le prix, la qualité, la violence et qui tient le commerce.
- Sept refuges (le village de fugitifs est une bande d'un genre de plus) ; la confiance en quatre crans et cinq façons d'entrer ; qui couvre et qui livre ; la rafle, la sortie au jour, la cascade quand l'emprise tombe.
- Les morceaux existants rangés un à un sous la règle, sans changer leur code en réglage `simple` ; ce qui n'est jamais envoyé (règles 5, 6, 11).
- Trois cas et un refuge de bout en bout (la cendre-bleue à Kharsel, les gens de la Rive, les Veilleurs de Corvelune, les Hautes-Sagnes).
- ADR 0204 (proposée). Le code : V4-336, V4-337, V4-338, V4-339.
- **Sources.** Relus ce jour par leurs résumés en ligne : Miron et Zwiebel 1991, Miron 1999, Kuran, Scott (texte caché). **Correction du ticket** : la Prohibition n'a pas « peu » baissé l'usage ; il est tombé au tiers puis remonté aux deux tiers, et la règle suit cette forme. De mémoire, non relus : Zomia, le marronnage, les jeux. Formules et seuils : choix maison.
- **Limites dites.** Rien n'est codé ni mesuré. Le moteur ne crée pas de ville : un refuge devient un État par la porte des bandes ou reste un repaire. Le genre `knowledge` attend V4-284.
