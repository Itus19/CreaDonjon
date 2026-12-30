# ☐ V4-311 — La mémoire du récit : ne pas se répéter sur des centaines d'heures, et rappeler ce qui a compté · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable, V4-302)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §10 · ADR 0198.

**Objectif.** Une tournure du texte d'avant ne revient pas tout de suite, et c'est tout. Une fois le ticket fait, la plume sait ce qu'elle a déjà écrit dans la partie (tournures, images, touches sensibles), les espace sur la durée, et se souvient des faits marquants pour y revenir : « Bran boite encore », « la salle est plus vide que la veille », « c'est la troisième fois que la garde vous arrête ».

**À faire.**
- Un anneau des 256 dernières tournures et touches, par identifiant court, à la place de `SceneAuJournal.tournures` : environ 5 Ko par partie, aucune table nouvelle. Mesurer le poids réel (`docs/QUOTAS.md`).
- La grammaire (V4-304) écarte ce qui est trop récent et préfère ce qui n'a jamais servi.
- Les rappels : des tournures conditionnées par le journal (même lieu revu, même personne revue après un fait marquant, un geste répété), bornées à ce que le personnage a vécu ou appris.
- Les premières fois se disent : premier passage dans un lieu, première neige, premier mort.

**Sous-tâches Haiku** : tirer mille tours et relever les tournures lues plus de cinq fois.

**Critères d'acceptation**
- [ ] Sur mille tours tirés au banc (V4-312), aucune tournure ne revient à moins de vingt tours d'écart tant qu'une autre convient (test).
- [ ] Revenir dans un lieu après un fait marquant produit un rappel, et seulement si le personnage y était ou l'a appris (test).
- [ ] Le poids de la mémoire par partie est mesuré et écrit dans le ticket.

**Dépend de.** V4-304 ; V4-307 pour les touches sensibles.
