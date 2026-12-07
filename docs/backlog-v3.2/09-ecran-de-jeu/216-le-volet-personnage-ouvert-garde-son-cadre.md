# ☑ V3.2-216 — Le volet personnage ouvert garde son cadre et sa jauge de charge · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Objectif.** Replié, le volet de droite (la fiche du personnage) est une carte cadrée ; ouvert, le cadre disparaissait : le nom et les jauges flottaient sur le fond et seul le panneau des onglets restait encadré. En plus, la jauge **Charge** se voyait repliée mais manquait ouverte. Demandé par Gab le 7 décembre ; esquisses : <https://claude.ai/artifact/EaP5JxYPv9i2fuiEiwT9Tw>, option **B** choisie (en-tête ancré, corps cadré).

**À faire.**
- `FicheJouableEnTete` devient un bandeau cadré (`border-edge`, `bg-panel-raised`, mêmes coins que la bande repliée) : nom, états, identité, les cinq jauges en rangée, puis vitesse, maîtrise et inspiration sur une ligne. Il ne défile pas ; seul le panneau des onglets défile dessous.
- Les cinq jauges (CA, PV, niveau, **charge**, épuisement) sont définies une seule fois (`CinqJauges`), lues dans `JaugesBande` ; la bande repliée et le bandeau ouvert les partagent, donc la même forme et la même lecture dans les deux états.
- Règles : `src/core` intact, rien de stocké (règle 16), aucun libellé nouveau (clés `solo.bande*` déjà là).

**Sous-tâches Haiku** : planche du catalogue (`docs/catalogue/Fiche.dc.html`, `Solo.dc.html`) si elle montre l'ancien en-tête.

**Critères d'acceptation**
- [x] Ouvert, l'en-tête de la fiche est dans un cadre de même bordure et même fond relevé que la bande repliée.
- [x] Les cinq jauges, Charge comprise, s'affichent en rangée à l'ouverture, avec les mêmes infobulles qu'à l'état replié.
- [x] Le contenu des onglets défile sans que le bandeau bouge.
- [ ] À vérifier à l'écran par Gab, thèmes sombre et clair.

**Dépend de.** V3.2-16 (jauges de la bande), V3.2-25.

**Ce qui a été fait.** 7 décembre : `components/solo/FicheJouableEnTete.tsx` (bandeau, `CinqJauges`, `TroisFaits` en ligne), `BandeFiche.tsx` (réutilise `CinqJauges`), `FicheJouableSolo.tsx` (passe `jauges`, retire les valeurs devenues inutiles). Vérifié : `tsc` et `eslint` sans erreur.
