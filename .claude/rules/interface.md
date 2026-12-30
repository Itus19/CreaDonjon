---
paths:
  - "components/**"
  - "app/**/*.tsx"
  - "lib/**/*.tsx"
  - "src/styles/**"
  - "messages/**"
  - "docs/catalogue/**"
---

# Interface

Chargé quand la session touche un composant, une page, les styles, les libellés ou le catalogue (V3.2-152).

- **Avant tout code d'interface** : `docs/CHARTE-UI.md` (§2 à §6 : jetons, recettes, rayons, états d'écran). Jamais d'émoji : icônes au trait ou glyphes de texte (§10).
- **Catalogue** : cherche l'élément au §9 de la charte et réutilise-le. La planche (`docs/catalogue/*.dc.html`, jusqu'à 340 Ko) se lit **par section** : trouve-la dans `docs/catalogue/SOMMAIRE.md`, puis `npm run catalogue:section -- <Planche> <identifiant>`. Après un ajout ou un renommage de section : `npm run catalogue:sommaire`. Un élément nouveau ou modifié met sa section à jour (`docs/catalogue/README.md`).
- **Une mécanique de jeu à montrer** (réaction, sauvegarde, action, zone ou pose sur le plan, budget du tour, option d'un jet, état, outil du MJ) : `specs/grammaire-des-mecaniques.md` §1 et §3, puis la section de sa forme au §2. Le ticket écrit « Forme : … », réutilise le composant de la forme et les mots du §4 ; des esquisses seulement si aucune forme ne convient (ADR 0179).
- **Un écran, un hook de chargement, un layout ou une route lue par un écran** : `docs/CABLAGE.md` §4 (règles C1 à C7) avant de coder ; le test `lib/cablage.test.ts` ne doit pas monter.
- **Zone qui défile, colonnes** (ADR 0192) : jamais d'`overflow-y-auto` nu, mais `.zone-defilante` (`app/globals.css`) ; les colonnes suivent la place (`@container`), pas l'écran ; une case vide ne garde pas sa place.
- **Libellés** dans `messages/fr.json` et `messages/en.json`, même clé ; écriture inclusive, tournure épicène d'abord (`docs/CHARTE-UI.md` §12).
- Aucun composant client n'accède à la base (règle 21) ; l'autorisation passe par `canEditEntity` (règle 22).
- **Écran du solo ou du compagnon** : `specs/module-joueur-et-solo.md`, à la section concernée.
