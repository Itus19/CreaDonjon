# ☑ V4-34 — Les enfants de deux espèces : les règles de l'une, le physique des deux · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [06-l-heredite-des-traits](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Rien ne dit aujourd'hui ce qu'est l'enfant d'une elfe et d'un orc. Choix de l'auteur (8 décembre) : pas d'espèce intermédiaire. L'enfant prend l'espèce de l'un des deux parents pour les règles, et son physique mêle les deux.

**À faire.**
- Vérifier d'abord ce que disent les règles 2024 sur ce point, dans le SRD du dépôt et dans le manuel de l'auteur, et le citer dans le compte rendu.
- Dans `src/core`, tests d'abord : l'espèce « de règles » se tire chez l'un des deux parents, à graine fixe ; la fiche garde l'autre comme ascendance, sans effet de règle.
- Les traits physiques se tirent comme dans V4-33, chaque parent apportant les traits de son espèce (oreilles, stature, teint).
- Dans les répartitions par peuple (V4-32), une population mêlée reste comptée par espèce de règles.
- La page du wiki dit les deux ascendances ; le portrait peut les montrer.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] L'enfant de deux espèces a une seule espèce pour le moteur, et les deux ascendances sur sa fiche (test).
- [x] Son portrait reçoit des traits des deux parents (test).
- [x] Aucune entrée de ruleset n'est créée ni modifiée (règle 18).

**Dépend de.** V4-33.

**Ce qui a été fait** (28 décembre 2026).
- **Ce que disent les règles 2024** : rien sur les enfants de deux espèces. Le SRD 5.2.1 ne connaît qu'une espèce par personnage : « Lorsque vous choisissez une espèce, votre personnage reçoit tous les traits spéciaux indiqués pour celle-ci. » L'ancien demi-elfe n'y est plus (il reste dans le SRD 5.1). Le document de l'auteur (90 pages, notes sur le Manuel) ne contient que l'aasimar, sans règle générale. Le choix du 8 décembre ne contredit donc rien.
- **L'espèce de règles** (`src/core/worldgen/especes.ts`) : celle d'un des deux parents, à graine fixe. Une espèce déjà choisie reste. Deux lignages d'une même espèce n'en font qu'une.
- **L'ascendance** : un champ facultatif de la fiche, `character.ancestries` (deux au plus, sans migration), que le moteur de règles ne lit pas. La fiche publique, l'en-tête de la fiche et la fiche du solo l'affichent.
- **Le physique** : chaque trait vient d'un parent ou de l'autre (V4-33), et l'autre espèce laisse une marque visible, « Ascendance » dans l'encadré (« deux canines qui dépassent »). Le récit et le portrait la reçoivent.
- **Où cela joue** : les naissances pendant une absence, l'héritier ou l'héritière, et les PNJ rencontrés dont le wiki connaît les parents.
- **Corrigé au passage** : l'espèce d'un parent se lit maintenant sur sa fiche, plus seulement dans ses textes.
- **Les peuples** : rien à changer, les populations se comptent toujours par peuple ; aucune espèce intermédiaire n'existe.
- Aucune fiche de règles créée ni modifiée (règle 18), aucune migration SQL.
