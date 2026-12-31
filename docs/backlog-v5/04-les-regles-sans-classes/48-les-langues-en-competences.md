# ☑ V5-48 — Les langues comme compétences · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Une fois le ticket fait, parler, lire et marchander dans une langue dépendent de son niveau (§2.5).

**À faire.**
- Accorder avec ce que V4-377 et V4-383 gardent pour chaque personne : un niveau par langue au lieu d'un oui ou non, lu selon le profil.
- La parole plafonnée par la langue employée ; les langues de même souche à moitié ; la langue maternelle à 9.
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Persuasion 10 en Elfique 3 se joue à +3 (test).
- [x] Avec le SRD, les langues sont inchangées (test).

**Dépend de.** V5-21 ; V4-377.

**Ce qui a été fait** (31 décembre 2026, sans migration)
- `src/core/rules/langues.ts` lit un niveau par langue quand la partie est sans classes : le sien, ou la moitié d'une langue de même souche. Comprendre, lire et se faire comprendre en découlent ; la carte « Tes langues » montre les niveaux.
- `porteeDeLaParole` retient les compétences de parole au niveau de la langue employée, face à une personne ou à la foule.
- Les leçons de langue de V4-345 et l'entraînement de V5-29 donnent des heures ; les dons des langues et l'enfance y comptent. Le MJ peut accorder des heures à une langue.
- Avec un ruleset à classes, rien ne change.

**Limites**
- Le palier 12 (textes anciens) ne se distingue pas encore : un livre ancien se lit dès le niveau 4 dans sa langue.
- Le plafond joue dans le solo ; à la table, le MJ juge.
