# ☑ V3.2-12 — Les volets : le fil s'étale, un onglet au bord de chaque volet · `M` · sans modèle IA — **codé le 25 novembre, à vérifier à l'écran**

Thème : [03-colonnes](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Demandé le 25 novembre**, captures à l'appui : volets fermés, le texte reste étroit au centre ; les languettes de repli sont mal placées (surtout la gauche, isolée loin du texte) et touchent la barre de défilement du fil et les bulles des PNJ. Esquisses et choix de l'auteur : <https://claude.ai/artifact/SY2zL6VoSLivR8tuu8yxgh> (options **A2** et **C1**).

**Aujourd'hui** (`components/solo/SoloShell.tsx`) : volets fermés, le fil est plafonné à `max-w-[80ch]` et centré (choix délibéré de V3.1-36, que l'auteur renverse). Les deux `PoigneeRepli` sont à mi-hauteur, dans la gouttière de 12 px, et le Monde replié disparaît entièrement.

**À faire.**
- **Le fil s'étale (A2).** Le cadre du fil (barre de défilement, bulles du joueur, boîte de saisie) prend toute la largeur libérée. Seuls les paragraphes de narration gardent un plafond, vers 110 caractères. Retirer le commentaire « le fil ne s'étale pas » et dire pourquoi le plafond est sur le paragraphe, pas sur la colonne.
- **Un onglet accroché au volet (C1).** Chaque bouton de repli devient un onglet qui sort du bord intérieur de son volet, **en haut**, au niveau de la première ligne du fil. Même recette que l'onglet du menu principal (`Rail.tsx`, « replierMenu » : bordure ouverte côté volet, coins arrondis côté fil). Ouvert ou fermé, l'onglet garde sa hauteur et suit le bord.
- **Un couloir de 20 px** entre les colonnes au lieu de 12, et la barre de défilement du fil rentrée d'un cran (marge intérieure) pour ne jamais toucher l'onglet.
- **Le Monde replié devient une bande** d'environ 44 px, comme la fiche devient une bande de jauges. La bande montre les icônes des quatre onglets (Wiki, Quêtes, Présents, Règles) ; un clic rouvre le volet sur cet onglet. Garder le piège noté dans le code : les deux bornes de `grid-template-columns` doivent rester des `minmax()` de même forme.
- Ne pas toucher à la boîte « Que fais-tu ? » au-delà de sa largeur (V3.2-2).

**Catalogue** : mettre à jour la planche `docs/catalogue/Solo.dc.html` (onglet de volet, bande du Monde, couloir).

**Remise à jour du 29 novembre.** Codé (`SoloShell.tsx`, `BandeMonde.tsx`). Sur la page solo, le volet gauche s'ouvre désormais depuis le rail de jeu (V3.2-55, V3.2-56) ; la bande du Monde reste pour le MJ à distance. Reste la vérification à l'écran.

**Critères d'acceptation**
- [ ] À 1440 px, les deux volets fermés : la barre de défilement du fil est au bord de la bande de la fiche, les bulles du joueur à droite, la narration plafonnée vers 110 caractères.
- [ ] Volets ouverts ou fermés, aucun onglet ne chevauche la barre de défilement, une bulle ou le nom d'un PNJ.
- [ ] Monde fermé : bande de 44 px, onglet à son bord ; un clic sur l'icône Présents rouvre le volet sur Présents.
- [ ] L'onglet garde sa hauteur entre ouvert et fermé ; le chevron indique ce qui va se passer.
- [ ] Rien ne change sous 1024 px (onglets de tablette, vues du téléphone).
- [ ] Le pli reste mémorisé par monde ; sans animation si les animations sont réduites.
