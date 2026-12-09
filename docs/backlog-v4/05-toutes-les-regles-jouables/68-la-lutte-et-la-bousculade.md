# ☑ V4-68 — La lutte et la bousculade, et l'état Empoigné · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'inventaire V4-30 (§4) : la Frappe à mains nues ne sait que frapper (`unarmedStrike.ts` annonce empoigner et pousser « avec le combat en solo », jamais faits) ; pousser n'existe que par la botte Poussée ; l'état Empoigné n'est pas joué (états : 13 %). Une fois le ticket fait, le personnage et les PNJ empoignent, poussent ou jettent à terre, et l'état Empoigné a ses effets.

**À faire.**
- **Empoigner** (SRD 2024, Frappe à mains nues) : la cible, à une taille au plus au-dessus, fait une sauvegarde de Force ou de Dextérité (à son choix, le moteur prend la meilleure) contre 8 + Force + maîtrise ; ratée, elle est Empoignée. Une main libre est nécessaire.
- **Pousser** : même sauvegarde ; ratée, poussée de 1,5 m ou À terre (au choix de qui pousse ; en solo le joueur le dit, sinon le moteur pousse).
- **L'état Empoigné** : Vitesse 0, désavantage aux attaques contre d'autres que l'agrippeur ; l'agrippeur la déplace à demi-vitesse ; s'échapper par une action (test d'Athlétisme ou d'Acrobaties contre le même DD). Entre dans `ENGINE_CONDITIONS` (`coverage.ts`) quand il est joué.
- **À terre** aussi, s'il ne l'est pas déjà en entier (se relever coûte la moitié du déplacement, avantage au contact, désavantage à distance).
- **PNJ** : « empoigner » et « pousser » entrent dans la liste fermée des tactiques (`npcRolls.ts`), selon leur but de combat (ADR 0122 : arrêter sans tuer, capturer).

**Critères d'acceptation**
- [x] « je l'empoigne » : sauvegarde du PNJ par le serveur, Empoigné sur un échec, sa Vitesse tombe à 0.
- [x] Un PNJ empoigné peut se dégager par une action.
- [x] « je le pousse à terre » : À terre sur un échec, avec ses effets.
- [x] Un PNJ dont le but est de capturer peut empoigner le personnage.
- [x] Tests du noyau d'abord ; le relevé compte Empoigné jouable.

**Dépend de.** V4-64.

**Ce qui a été fait** (9 décembre 2026).
- **Noyau** (`src/core/rules/lutte.ts`, tests d'abord) : tailles lues sur la fiche, DD 8 + Force + maîtrise (maîtrise d'après le FP pour une fiche allégée), empoigner et pousser (une taille au plus au-dessus, une main libre pour empoigner), la sauvegarde au meilleur de Force ou Dextérité (états et Esquiver compris), s'échapper (Athlétisme ou Acrobaties, le meilleur), se relever (moitié de la Vitesse), traîner (demi-vitesse sauf Très petite ou deux tailles plus petite), empoignade rompue (agrippeur à 0 PV, Neutralisé, ou plus au contact), et la lutte dans la liste fermée des tactiques (`tactiqueDeLutte`, `doitSeDegager`).
- **Déplacement forcé, brique C11** (`src/core/rules/deplacementForce.ts`) : une seule fonction, pousser ou attirer de X m en ligne droite depuis la source, arrêtée par un mur, un meuble ou une créature ; sans plan, par les zones. V4-113 en fera la forme de l'effet `move`, V4-119 y branchera la botte Poussée.
- **Solo, personnage** (`lutteSolo.ts`, lexique `LUTTE_FR`, même lecteur que les actions communes) : « je l'empoigne », « je le pousse », « je le pousse à terre », « je me dégage », « je me relève », « je le lâche ». Empoigner ou pousser remplace une attaque ; la cible sauvegarde au serveur ; Empoigné est posé avec sa source (le même effet que le MJ pose à la main, `poserEtatAvecSource`). Un objet nommé (« je pousse la porte ») n'est pas une lutte. Empoigné, le personnage ne bouge plus sur le plan ni en reculant ; à terre il rampe (chaque mètre en coûte deux) ; sa prise le suit quand il bouge et le ralentit.
- **Solo, PNJ** (`soloNpcTurns.ts`) : un PNJ qui veut arrêter (la garde) empoigne, puis jette à terre sa prise, puis frappe ; un PNJ empoigné se dégage s'il veut fuir ou survivre, vise un autre que son agrippeur ou ne l'atteint pas ; un PNJ à terre se relève au début de son tour (pas s'il est empoigné) ; les prises rompues cessent avant que quiconque agisse.
- **Fin du combat** : Empoigné et À terre tombent (`endCombat`).
- **Relevé** : Empoigné et À terre n'ont plus de lacune (`ECARTS_DES_ETATS`) et passent jouables. `docs/couverture-srd.md` n'est pas régénéré ici (pas de clé de service dans le nuage) : à relancer après la fusion.
- **Limites** : la taille du personnage est prise Moyenne (la fiche ne la porte pas) ; un PNJ empoigne de toute son action (pas une attaque de sa multiattaque) et seulement s'il a des mains (humanoïde, géant, fiélon…) ; l'empoignade posée par une attaque de monstre (« Grappled, escape DC 13 ») n'a toujours pas de source ni de DD lu (V4-107), s'en dégager prend le DD du plus fort ennemi au contact ; « Annuler ce tour » ne retire pas l'effet qui tient une empoignade ; à la table, rien de nouveau (le MJ pose les états à la main, avec « par qui »).
