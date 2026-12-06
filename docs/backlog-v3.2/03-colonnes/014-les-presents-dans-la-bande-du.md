# ☑ V3.2-14 — Les présents dans la bande du Monde fermé · `S` · sans modèle IA — **codé le 25 novembre, à vérifier à l'écran**

Thème : [03-colonnes](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Demandé le 25 novembre.** Volet gauche fermé, la bande montre un rond par personne présente, avec ses initiales et un anneau qui dit comment elle **semble** percevoir le personnage. Esquisses : <https://claude.ai/artifact/SY2zL6VoSLivR8tuu8yxgh#presents>, option **D2** choisie.

**À faire.**
- **L'anneau est une jauge.** Couleur du cran d'amitié perçu (du rouge « haineux » au vert-bleu « dévoué ») **et** longueur de l'arc (un petit bout pour « haineux », la moitié pour « indifférent », le tour complet pour « dévoué ») : même langage que l'anneau des PV, et lisible sans distinguer le rouge du vert. Couleurs par jetons (`src/styles/tokens.css`), contraste vérifié.
- **L'attirance a son cercle.** Un second cercle fin, rose, à l'extérieur, rempli au tiers, aux deux tiers ou en entier (intrigué·e, attiré·e, épris·e), seulement quand le PNJ a montré de l'attirance (V3.2-13).
- **Rangés par distance** (au contact, proche, loin), séparés d'un trait ; les lointains un peu pâlis.
- **Pointillés** pour une esquisse sans fiche, comme sa carte dans l'onglet Présents.
- **Halo** léger sur le PNJ qui a parlé au dernier tour.
- **Au survol**, une étiquette : nom et crans en mots (« Mabelle du Fanal · cordiale · intriguée »). **Au clic**, le volet se rouvre sur Présents, à cette personne. Le rond est un bouton, avec un nom accessible complet.
- Le même rond devant chaque carte de l'onglet Présents ouvert.
- Un changement de deux crans ou plus fait pulser l'anneau une fois (rien si les animations sont réduites).

**Câblage** : aucune requête de plus, la scène arrive déjà avec la page ; les données viennent du champ posé par V3.2-13.

**Catalogue** : nouvelle entrée « rond de présent » sur `docs/catalogue/Solo.dc.html`.

**Remise à jour du 29 novembre.** Codé (`RondsPresents.tsx`). Sur la page solo, les présents passent dans le rail de jeu (V3.2-55) ; la bande les garde pour le MJ à distance. Reste la vérification à l'écran.

**Critères d'acceptation**
- [ ] Les cinq personnes des esquisses s'affichent avec le bon cran, dans l'ordre des distances.
- [ ] Un PNJ qui feint l'amitié montre l'anneau de l'amitié feinte ; sa vraie attitude n'est nulle part dans la réponse du serveur.
- [ ] Un PNJ qui n'a montré aucune attirance n'a pas de cercle rose ; un monde qui a désactivé les romances n'en montre jamais.
- [ ] En niveaux de gris, les sept crans restent distincts par la longueur de l'arc.
