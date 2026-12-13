# ☑ V4-171 — Le clerc complet, niveaux 1 à 20, Domaine de la Vie compris · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Neuvième classe rendue jouable de bout en bout, après le guerrier (V4-70), le roublard (V4-125), le magicien (V4-129), le barbare (V4-130), l'ensorceleur (V4-134), l'occultiste (V4-136), le paladin (V4-146), le barde (V4-145) et le druide (V4-167). Le relevé du 12 décembre donne 4 aptitudes jouables sur 16 (`docs/couverture-srd.md`, « Clerc ») ; Conduit divin est partiel. Une fois le ticket fait, un clerc du Domaine de la Vie se joue du niveau 1 au niveau 20, en solo comme à la table.

**Pourquoi le clerc maintenant.** Les classes de l'ordre de l'auteur (roublard, paladin, barde, guerrier, druide) sont faites ; restent le clerc, le moine et le rôdeur, sans ticket. Le clerc d'abord : c'est le soigneur de la table, et ses briques (soins renforcés, cibles filtrées par type) servent ensuite aux sorts de soin de toutes les classes.

**Les règles qui manquent**, d'après le relevé :
- **Incantation** (1) : jouée en code comme les autres lanceurs (Sagesse, lanceur complet, sorts préparés) ; la compter jouée.
- **Ordre divin** (1) : Protecteur (armes de guerre, armures lourdes) ou Thaumaturge (un sort mineur de plus, + mod. de Sagesse aux tests d'Arcanes et de Religion, au moins +1).
- **Conduit divin** (2) : **Étincelle divine** (action Magie, une créature à 9 m, 1d8 + Sagesse en PV rendus, ou JS de Constitution contre des dégâts nécrotiques ou radiants, moitié si réussite ; 2d8 au niveau 7, 3d8 au 13, 4d8 au 18) et **Renvoi des morts-vivants** (action Magie, chaque Mort-vivant choisi à 9 m, JS de Sagesse, Effrayé et Neutralisé 1 minute ; fin s'il subit des dégâts, si le clerc est Neutralisé ou meurt).
- **Calcination de Mort-vivant** (5) : au Renvoi, autant de d8 que le mod. de Sagesse (au moins 1) en dégâts radiants à chaque Mort-vivant qui rate ; ces dégâts ne mettent pas fin au renvoi.
- **Impacts bénis** (7) : Impact divin (une fois par tour, +1d8 nécrotique ou radiant à une attaque d'arme qui touche) ou Incantation puissante (+ mod. de Sagesse aux dégâts des sorts mineurs de clerc) ; **Impacts bénis améliorés** (14) : Impact divin à 2d8 ; Incantation puissante donne aussi deux fois le mod. de Sagesse en PV temporaires à une créature à 18 m quand un sort mineur de clerc inflige des dégâts.
- **Intervention divine** (10) : action Magie, un sort de clerc du 5e niveau ou moins (pas une réaction), lancé sans emplacement ni composante matérielle ; une fois par repos long. **Intervention divine suprême** (20) : Souhait possible ; alors 2d4 repos longs avant de recommencer.
- **Domaine de la Vie** : Disciple de la Vie (3 : un sort de soin lancé par un emplacement rend 2 + niveau de l'emplacement de plus), Survivance (3 : action Magie, un Conduit divin, 5 × niveau de Clerc en PV répartis entre des créatures En péril à 9 m, sans dépasser la moitié de leur maximum), Guérisseur béni (6 : après un sort de soin lancé par un emplacement sur autrui, le clerc regagne 2 + niveau de l'emplacement), Guérison suprême (17 : les dés de soin d'un sort ou d'un Conduit divin valent leur maximum). Les sorts du domaine sont déjà toujours préparés.

**À faire.** En solo, la phrase choisit (« je renvoie les morts-vivants », « étincelle divine sur Brann », « Survivance ») ou la carte de l'aptitude ; à la table, **esquisses d'abord** pour chaque geste nouveau (Survivance : répartir les PV ; Intervention divine : choisir le sort), et le choix de l'auteur.

**Critères d'acceptation**
- [ ] Le relevé régénéré donne le clerc à 16 / 16, ou nomme chaque morceau sorti en ticket.
- [ ] Un clerc de la Vie de niveau 20 joue un combat solo complet : Étincelle divine (soin et dégâts), Renvoi avec Calcination contre des morts-vivants, Impact divin, Survivance, un Soins lancé par emplacement avec Disciple de la Vie, Guérisseur béni et Guérison suprême, Intervention divine.
- [ ] À la table, Survivance et Intervention divine se jouent selon l'esquisse choisie.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-107 (filtre de cible par type), V4-133 (Faveur épique), V4-167 (le patron des classes complètes).

**Ce qui a été fait** (12-13 décembre 2026, ADR 0169, PR 356 fusionnée le 13 ; couverture après réimport : clerc 16 aptitudes jouables sur 16)
- **Noyau** : `src/core/rules/clerc.ts` (soins renforcés, Survivance, Intervention divine, phrases du solo, fin du Renvoi) ; l'effet `heal` gagne `pool` et `up_to_half`, le filtre de cible `bloodied` ; `maxDiceCounts` (`src/core/formula/maxDice.ts`) met les dés de soin au maximum ; les cibles de modificateurs `heal.slot_bonus`, `heal.self_on_others`, `heal.max_dice` se lisent dans `DerivedSheet.healing` ; le déclencheur `spell_cast` peut se limiter aux sorts mineurs (`cantrip`). 22 tests dans `clerc.test.ts`.
- **Fiches** (`data/srd/*-2024.json`) : Étincelle divine (soin, nécrotique, radiant), Renvoi des morts-vivants (émanation de 9 m, Morts-vivants seulement, JS de Sagesse, état « Renvoyé » = Effrayé + Neutralisé 1 minute, fin aux dégâts subis), Calcination (variante ajoutée par patch), Ordre divin, Impacts bénis et leur amélioration, Intervention divine (ressource), Disciple de la Vie, Guérisseur béni, Guérison suprême, Survivance.
- **Serveur** : `castSpell` lance par Intervention divine (sans emplacement ni composante matérielle ; Souhait au niveau 20, 2d4 repos longs), ajoute Disciple de la Vie et Guérison suprême à tout sort de soin, Guérisseur béni au lanceur (solo et table) ; `renvoiAuTour.ts` met fin au Renvoi quand le clerc est Neutralisé ou tombe (bascule de tour à la table, après le tour des PNJ en solo) ; une zone sans plan prend les cibles nommées, avec un avertissement.
- **Solo** (`clercSolo.ts`) : « je renvoie les morts-vivants (en les calcinant) », « étincelle divine sur Brann / radiante sur le zombie », « Survivance » (alliés en péril, les plus blessés d'abord) ; « par Intervention divine » dans la phrase d'un sort.
- **Table** (choix de l'auteur, 12 décembre) : esquisse 1A, Survivance se coche et le moteur répartit, avec la part de chacune ; esquisse 2A, la pastille « Intervention divine » sous un sort du 1er au 5e niveau (Souhait au 20).

**Complété avant fusion** (12 décembre, à la demande de l'auteur)
- Intervention divine sur tout sort de clerc, préparé ou non : en solo, la barre connaît aussi les sorts de la liste du clerc (lus en mémoire du serveur, `sortsDIntervention.ts`) sous une forme explicite (« le sort de Soins de groupe »), et ne les lance qu'avec « intervention divine » dans la phrase ; à la table, la rangée « Intervention divine » (esquisse 3A) lit la liste au toucher (route `divine-intervention`).
- Incantation puissante : le bonus ne vaut que pour les sorts mineurs de la liste de la classe (cibles `damage.spell.cantrip.<liste>`, aussi pour le druide).
- Incantation puissante améliorée : seulement après un sort mineur de clerc qui a blessé ce tour (usage daté `sort_mineur:degats`, nombre `turn.cantrip_damage`), à soi ou à une créature à 18 m ; le solo la donne de lui-même (l'allié nommé, sinon soi), la table par la carte de l'aptitude, que le fil annonce.
- Le Mort-vivant renvoyé passe son tour à s'éloigner du personnage de toute sa Vitesse (sur le plan, ou d'une zone sans plan).
- La fin du Renvoi lit les PV et les états sur la ligne du combat quand elle les porte : un PNJ qui a une fiche de personnage est suivi comme un PJ.
- (13 décembre) Une sauvegarde contre un sort mineur de clerc demandée à un PJ, cible seule ou zone (Mot de radiance) : la demande porte l'entité du clerc (`potent_caster`), et la réponse qui blesse date son usage du tour ; la carte de PV temporaires s'ouvre.

**Limites**
- En solo, un compagnon bâti avec une fiche de personnage (clerc ou autre classe) n'est pas joué par le moteur : repris par [V4-177](177-un-compagnon-a-fiche-de-personnage-joue-en-solo.md).
