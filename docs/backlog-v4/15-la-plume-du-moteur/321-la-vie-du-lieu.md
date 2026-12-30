# ☑ V4-321 — La vie du lieu : la table voisine parle des nouvelles, du prix du pain et de la loi · `M` · sans modèle IA · Modèle conseillé : Opus (tournures : Fable)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §13 quater · ADR 0198 · audit `docs/audit/2026-12-30-recit-sans-ia.md`.

**Objectif.** Les nouvelles, les rumeurs, les prix, les lois et les événements que le moteur calcule n'arrivent au fil que si l'on interroge quelqu'un. Une fois le ticket fait, un lieu fréquenté laisse entendre, de temps en temps, un sujet que le moteur porte déjà : « À la table voisine, on se plaint du prix du sel. »

**À faire.**
- Un fait `entendu` tiré à graine fixe, au plus un par texte et pas à chaque tour, parmi ce qui circule vraiment dans le lieu : nouvelles en route (V4-46), rumeurs, prix qui ont bougé (V4-85), loi récente (V4-47), événement de la ville.
- Ce qui est entendu est **su** : la découverte et le journal l'enregistrent comme si quelqu'un l'avait dit (même chemin que V4-22). Un ouï-dire reste un ouï-dire.
- Seulement là où l'on parle (`foule` au moins `du_monde`, lieu de parole), et jamais un secret.
- Le sujet entendu devient un sujet de conversation possible (V4-228).
- Le niveau de langue de ceux qui parlent suit le lieu (V4-318) quand ce ticket est là.

**Sous-tâches Haiku** : compter les sortes de sujets disponibles dans trois villes de banc.

**Critères d'acceptation**
- [x] Dans une taverne pleine, un sujet réel du monde s'entend en quelques tours ; dans une pièce vide, jamais (test).
- [x] Ce qui est entendu figure dans ce que le personnage sait, avec sa source (test).
- [x] Aucun sujet gardé ou secret ne s'entend (test).

**Dépend de.** V4-304 ; V4-22, V4-46 (faits).

**Ce qui a été fait (30 décembre 2026).**
- `src/core/plume/vieDuLieu.ts` (pur) dresse les sujets et tire : événements visibles de la ville depuis deux jours, peines de la loi, édits sur le commerce, denrées qui manquent ou abondent ici. Un sujet déjà su (facette de la ville, « Cours connus », nouvelle du lieu) n'y entre pas. La sorte se tire avant le sujet, pour que l'unique édit s'entende autant que les nombreuses rixes.
- `src/server/services/vieDuLieu.ts` écrit ce qui est appris avec sa source : témoignage sur la page de la ville (« Selon Mabelle : … »), facette `law:` ou `edict:`, ou rumeur dans « Cours connus ». La phrase rejoint les nouvelles du lieu, et devient ainsi un sujet de conversation.
- Une chance sur trois par tour, dès quatre personnes capables de parler ; jamais en entrant, ni quand quelqu'un parle au personnage, ni si un des derniers tours en a déjà donné ; trois par lieu et par jour de jeu au plus.
- 215 textes (`entenduFr.ts`), par sorte de lieu et par niveau de langue.
- Comptage au banc (un soir de taverne) : bourg de 300 personnes, 1 événement, 9 lois, 1 édit ; ville de 6 000, 63 événements ; capitale de 60 000, 965 événements.
- Les nouvelles de la route (V4-46) et les prix d'ailleurs (V4-86) se disaient déjà à l'arrivée : elles ne sont pas tirées une seconde fois.

**Limites.** La phrase entendue garde l'orthographe courante : ni accent (V4-310) ni défaut de prononciation (V4-309) sur la citation. Les événements de la semaine (fête, foire) ne se racontent pas encore après coup.
