# ☑ V5-82 — Des visages qui se transmettent · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-les-images-du-monde](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Étude.** `docs/audit/2027-01-02-heredite-des-traits.md`. §2 à §4.

**Objectif.** Cinq traits seulement se transmettent, aucun du visage : parmi dix personnes d'une ville, on ne reconnaît l'enfant de quelqu'un qu'une fois sur deux. Une fois le ticket fait, chaque visage a ses traits, et ils passent dans la famille.

**À faire.**
- Dans `src/core/worldgen/traits.ts`, tests d'abord : des listes fermées pour la forme du visage, le nez, la mâchoire, les sourcils, la bouche, la texture des cheveux, et une marque de famille (taches de rousseur, fossette, mèche blanche…), absente chez la plupart. Une valeur ordinaire fréquente, des valeurs rares : c'est ce qui est rare qui se reconnaît.
- Ces traits entrent dans la répartition d'un peuple et dans ce que change une espèce, comme les cinq premiers. Les taches de rousseur, la fossette et les sourcils épais quittent les signes propres à la personne ; une page qui les porte déjà les garde.
- L'hérédité : une part « aïeul » prise chez un grand-parent connu (l'étude propose 12 %), sinon la valeur voisine d'aujourd'hui.
- Le **genre** devient un fait de la page d'un PNJ, d'après la parenté calculée quand elle en donne un, sinon tiré. Neutre compris ; une fiche ou des pronoms écrits l'emportent.
- Le récit d'un tour ne reçoit que les deux ou trois traits de visage les plus marquants : la consigne reste courte. Le portrait les reçoit tous.
- Une page déjà née garde ses traits : on complète ce qui manque, on ne retire rien.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Sur 1 500 familles à graine fixe, on reconnaît l'enfant parmi dix au moins 70 % du temps, et la fratrie au moins 55 % (test).
- [x] Une personne déjà tirée garde stature, carrure, teint, cheveux et yeux (test).
- [x] Deux personnes sans lien d'une même ville ne se ressemblent pas plus qu'avant, en part de traits communs (test).

**Dépend de.** Rien. Avant V5-56, dont la table de mots couvre ces listes.

**Ce qui a été fait** (2 janvier 2027, sans migration).
- Sept traits de visage dans `traits.ts` et `especes.ts` ; un grand-parent connu ressort douze fois sur cent. Les cinq anciens traits d'une personne déjà tirée ne changent pas (relevé sur l'ancien code).
- Le genre est une ligne de l'encadré « Traits physiques », lue par `genreDeLaPage.ts` partout où il compte ; un notable l'a dès la naissance de sa page (une lecture et une écriture de plus à cette naissance).
- Une page d'avant est complétée à la prochaine rencontre, trois personnes par tour. Ce que son portrait dit d'un visage fait taire le trait, jamais l'inverse.
- Non essayé dans une vraie partie. Détail : `specs/histoire-du-monde.md` §30.5.
