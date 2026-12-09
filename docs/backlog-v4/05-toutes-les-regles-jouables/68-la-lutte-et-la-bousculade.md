# ☐ V4-68 — La lutte et la bousculade, et l'état Empoigné · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'inventaire V4-30 (§4) : la Frappe à mains nues ne sait que frapper (`unarmedStrike.ts` annonce empoigner et pousser « avec le combat en solo », jamais faits) ; pousser n'existe que par la botte Poussée ; l'état Empoigné n'est pas joué (états : 13 %). Une fois le ticket fait, le personnage et les PNJ empoignent, poussent ou jettent à terre, et l'état Empoigné a ses effets.

**À faire.**
- **Empoigner** (SRD 2024, Frappe à mains nues) : la cible, à une taille au plus au-dessus, fait une sauvegarde de Force ou de Dextérité (à son choix, le moteur prend la meilleure) contre 8 + Force + maîtrise ; ratée, elle est Empoignée. Une main libre est nécessaire.
- **Pousser** : même sauvegarde ; ratée, poussée de 1,5 m ou À terre (au choix de qui pousse ; en solo le joueur le dit, sinon le moteur pousse).
- **L'état Empoigné** : Vitesse 0, désavantage aux attaques contre d'autres que l'agrippeur ; l'agrippeur la déplace à demi-vitesse ; s'échapper par une action (test d'Athlétisme ou d'Acrobaties contre le même DD). Entre dans `ENGINE_CONDITIONS` (`coverage.ts`) quand il est joué.
- **À terre** aussi, s'il ne l'est pas déjà en entier (se relever coûte la moitié du déplacement, avantage au contact, désavantage à distance).
- **PNJ** : « empoigner » et « pousser » entrent dans la liste fermée des tactiques (`npcRolls.ts`), selon leur but de combat (ADR 0122 : arrêter sans tuer, capturer).

**Critères d'acceptation**
- [ ] « je l'empoigne » : sauvegarde du PNJ par le serveur, Empoigné sur un échec, sa Vitesse tombe à 0.
- [ ] Un PNJ empoigné peut se dégager par une action.
- [ ] « je le pousse à terre » : À terre sur un échec, avec ses effets.
- [ ] Un PNJ dont le but est de capturer peut empoigner le personnage.
- [ ] Tests du noyau d'abord ; le relevé compte Empoigné jouable.

**Dépend de.** V4-64.

**Ce qui a été fait** (à remplir à la clôture).
