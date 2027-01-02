# ☐ V5-92 — L'écran du retour : un résumé, puis chaque conflit côte à côte · `M` · sans modèle IA · Modèle conseillé : Sonnet (lignes directrices : Fable, `specs/wiki-hors-ligne.md`)

Thème : [02-le-wiki-hors-ligne](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** L'arbitrage est le seul moment où le MJ décide contre ou pour ce qu'une personne de sa table a écrit. L'écran doit montrer les deux versions, dire qui a écrit et quand, et ne jamais choisir à sa place quand l'autre version vient de quelqu'un d'autre. Demande de l'auteur du 7 décembre 2026 (ADR 0141) ; conception : V5-6, ADR 0243, `specs/wiki-hors-ligne.md`.

**À faire.**
- **Esquisses avant tout code**, avec un cas simple (un bloc de texte) et un cas chargé (dix conflits dont une fiche supprimée et un champ d'en-tête) ; le fil prend celle qu'il recommande (autonomie du 27 décembre).
- Le résumé : ce qui monte, ce qui descend, les conflits, les signalements (doublon possible), puis « Appliquer », qui attend tant qu'un conflit n'a pas de choix.
- Par conflit : les deux versions rendues comme dans le wiki (pas du JSON), l'auteur et la date, les choix du tableau du §6.2, la présélection de l'ADR 0141.
- « Supprimé ou retiré de ta vue » pour une ligne disparue en ligne (§5.1).
- Une forme de `specs/grammaire-des-mecaniques.md` si l'une convient ; catalogue et planche à jour ; jamais d'émoji ; libellés épicènes dans `messages/`.

**Sous-tâches Haiku** : lancer les vérifications, cocher le backlog.

**Critères d'acceptation**
- [ ] Un conflit venu d'une autre personne n'a rien de présélectionné, et « Appliquer » est inactif tant qu'il n'est pas tranché.
- [ ] « Garder les deux » n'est pas offert pour un bloc unique par fiche.
- [ ] L'écran tient à 1280 px et à la largeur de la Surface (ADR 0192).
- [ ] La planche du catalogue existe.

**Dépend de.** V5-90 ; V5-91 pour « Appliquer ».

**Ce qui a été fait** (à remplir à la clôture).
