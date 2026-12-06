# ☑ V3.2-1 — Qui parle, et quand : les bulles du fil · `M` · sans modèle IA — **fait le 29 novembre**

Thème : [01-ecran-du-solo](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Constaté.** « Dans l'écran central le texte manque de clarté sur qui parle et quand. » Aujourd'hui le fil empile des paragraphes : l'action du joueur alignée à droite en petit, la narration en pleine largeur, et rien ne distingue une précision du MJ d'une réplique de PNJ. À six tours d'affilée, on ne relit plus rien.

**Demandé** : des bulles, avec une couleur par voix — joueur, MJ (l'IA qui précise), PNJ — et dedans, au minimum l'heure et la date en jeu.

**Proposition (à trancher par l'auteur avant de coder).**

*Trois voix, trois traitements — et surtout pas trois bulles.* Une bulle par paragraphe rendrait le récit illisible : c'est du texte long, pas du clavardage.

- **Le joueur** : bulle alignée à **droite**, fond `--players` très atténué, coin inférieur droit rompu. C'est son geste, il se lit d'un coup d'œil. (Le jeton `--players` existe déjà et porte exactement ce sens.)
- **La narration** : **pas de bulle**. Pleine largeur, texte de récit, avec un **liseré terracotta** (`--gm`) à gauche — la même marque que les passages du MJ dans le wiki. C'est le corps du texte, pas un message.
- **Un PNJ qui parle** : bulle alignée à **gauche**, fond `--panel-raised`, un filet `--link-entity` et le **nom du PNJ en tête**, cliquable vers sa fiche. Une voix nommée mérite d'être nommée.
- **Le MJ hors-jeu** (bouton « MJ », `askSoloGm`) : encadré distinct, sans bulle, marqué « hors du temps de jeu » — il ne doit jamais se confondre avec le récit.

*Ce que porte le pied d'une bulle*, en petit et discret :
- **l'heure et la date en jeu** (demandé) — « jour 1, 10h01 » ;
- **le genre du tour** quand il y en a un : « action libre », ou le jet et son issue (« Test de Force 14 · raté ») ;
- rien d'autre. Les conséquences gardent leur tiroir, les PV leur bandeau.

*À prévoir* : une planche de catalogue (`docs/catalogue/Solo.dc.html`), le téléphone à 390 px (les bulles ne doivent pas rogner le texte), et le contraste des fonds atténués vérifié en clair comme en sombre.

**Critères d'acceptation**
- [x] Six tours d'affilée se relisent sans hésiter sur qui parle.
- [x] Heure et date en jeu sur chaque tour (la ligne du tour, V3.2-27 : « +8 h · 06:08, jour 2 ») ; le nom du PNJ en tête de sa bulle (`npcName`, `Fil.tsx`).
- [x] Tient à 390 px ; planche du catalogue à jour.

*Fait le 18 novembre (les voix).* `Fil.tsx` : le joueur en bulle à droite bordée de `players`, la narration en pleine largeur au liseré `gm` et en `text-base` (c'est ce qui se lit vraiment, charte §4), la réplique d'un PNJ en bulle à gauche sur `panel-raised`. Le MJ hors-jeu garde son liseré d'accent. Vérifié au navigateur sur six tours : les trois voix se distinguent d'un coup d'œil.

*Reste, et c'est du serveur, pas du dessin.* Le pied de bulle attend deux choses que `FilItem` ne porte pas aujourd'hui :
- **l'heure et la date en jeu** : le fil n'a que `createdAt`, l'heure réelle. Le temps de jeu vit dans la scène, et le tour est journalisé AVANT que l'horloge avance (`journalTurn` puis `applyResolvedTurn`). Il faut le poser à l'écriture — jamais le rattraper après coup, le journal est en ajout seul.
- **le nom du PNJ qui parle** : `npcReaction` ne porte qu'un `npcId`. Le nom se résout dans `turnFil.ts`, pour que la bulle le nomme et le lie à sa fiche.
- La planche `docs/catalogue/Solo.dc.html` et le passage à 390 px.

*Fait le 29 novembre (390 px et planche).* Le fil rendu à 390 px (358 px de contenu, `p-4` de la coquille) avec tous ses genres de ligne, en clair comme en sombre : rien ne déborde, sauf un mot sans espace (une adresse collée par la personne qui joue), qui poussait l'écran à 674 px. Le fil porte maintenant `wrap-anywhere`, hérité par chaque ligne ; `break-words` ne suffisait pas, il ne réduit pas la largeur minimale d'une bulle. L'onglet du nom de PNJ passe à la ligne (`flex-wrap`) quand le nom est long. Contraste mesuré dans les cinq modes : 5,35 au plus bas (le nom du PNJ en mode doux), au-dessus du seuil AA de 4,5. Planche `Solo.dc.html` : section « Fil » mise à jour, avec un exemplaire à 390 px. (Les points « posés à l'écriture » plus haut ont été faits par V3.2-27 : la ligne du tour porte l'heure, `turnFil.ts` résout `npcName`.)
