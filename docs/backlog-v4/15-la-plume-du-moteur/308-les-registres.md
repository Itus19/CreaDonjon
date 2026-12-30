# ☐ V4-308 — Les registres : le ton de la partie, celui du lieu, et la longueur selon la situation · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable, V4-302)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §8 · ADR 0198.

**Objectif.** Toutes les tournures ont le même ton neutre. Une fois le ticket fait, la plume écrit dans le registre réglé pour la partie (sobre, âpre à la manière du réglage « Récit » de l'auteur, soutenu), le colore selon le lieu (un bouge, un temple, une cour) et adapte la longueur : bref en combat, ample en arrivant quelque part.

**À faire.**
- Un registre est une condition de tournure (V4-304) et un rang dans les champs lexicaux (V4-307) : aucune mécanique nouvelle.
- Le registre de la partie vient de `table_settings.recit` (réglage existant) ; celui du lieu se déduit de sa sorte et de sa richesse, jamais stocké.
- La personne du récit (« tu », « vous », troisième personne) devient un réglage que l'accordeur applique (V4-305).
- Une table des longueurs visées par situation (arrivée, tour calme, jet, combat, voyage, repos), reprise par le plan (V4-306).
- Les contenus durs suivent les réglages de contenu de la partie : le réglage coupe la mise en scène, jamais les faits.

**Sous-tâches Haiku** : vérifier que chaque symbole a au moins une tournure par registre.

**Critères d'acceptation**
- [ ] Le même tour donne trois textes distincts aux trois registres, avec les mêmes faits (test).
- [ ] Un tour de combat ne dépasse pas la longueur visée (test).
- [ ] Un symbole sans tournure dans un registre retombe sur le registre sobre, sans trou.

**Dépend de.** V4-304, V4-306, V4-307.
