# ☐ V5-93 — Cartes, épingles, images et relations traversent aussi · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable, `specs/wiki-hors-ligne.md`)

Thème : [02-le-wiki-hors-ligne](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Préparer hors ligne, c'est aussi poser des épingles sur une carte, ajouter un portrait, relier deux fiches. Ces lignes n'ont pas de version : elles demandent leurs propres règles au retour. Demande de l'auteur du 7 décembre 2026 (ADR 0141) ; conception : V5-6, ADR 0243, `specs/wiki-hors-ligne.md`.

**À faire.**
- Lignes rattachées à un bloc (§4.3) : `map_layers`, `map_regions`, `map_pins`, `block_images` ; elles suivent l'arbitrage de leur bloc ; le service relit l'empreinte juste avant d'écrire.
- Relations (§4.4) : clé naturelle, convergence, fiche à la corbeille ou purgée de l'autre côté.
- Images (§4.5) : dépôt par le service existant avant le bloc qui les cite ; image effacée en ligne (ADR 0057) redéposée depuis la machine ; `entity_assets`.
- Révisions mécaniques (§4.6), si un écran en crée d'ici là ; sinon le dire et laisser la règle écrite.

**Sous-tâches Haiku** : lancer les vérifications, cocher le backlog.

**Critères d'acceptation**
- [ ] Une épingle posée sur la machine arrive en ligne avec sa visibilité ; déplacée des deux côtés, elle sort en conflit.
- [ ] La même relation créée des deux côtés ne fait ni doublon ni conflit.
- [ ] Un portrait ajouté hors ligne s'affiche en ligne après le retour.
- [ ] Une image effacée en ligne et encore citée par un bloc de la machine est redéposée.

**Dépend de.** V5-91.

**Ce qui a été fait** (à remplir à la clôture).
