# LiA Le Havre

## Présentation

Cette intégration amène **LiA** dans Gladys : les trams A et B, les bus et le funiculaire de la Côte de Le Havre Seine Métropole. Elle donne les **prochains départs, corrigés en temps réel, avec leur retard**, aux arrêts que vous choisissez (trois dans le formulaire, jusqu’à 10 de plus avec un bouton), filtrés par ligne et par direction. Elle suit aussi le **trafic** de six lignes au plus (normal, info trafic, perturbé, très perturbé), d’après les alertes de LiA : déviations, arrêts non desservis, travaux, horaires exceptionnels. Chaque arrêt et chaque ligne devient un appareil à afficher sur un tableau de bord et à utiliser dans des scènes.

Les données viennent de l’**open data officiel de LiA** (`opendata.transports-lia.fr`, référencé sur `transport.data.gouv.fr`), sous licence ODbL : ni compte ni clé. Les **horaires** (GTFS) sont téléchargés une fois par jour s’ils ont changé, et gardés par l’intégration. Le **temps réel** (GTFS-RT) de tout le réseau est lu en **une seule requête pour tous les arrêts suivis**, chaque minute par défaut (toutes les 10 minutes quand aucun arrêt n’annonce rien dans la demi-heure, la nuit). Les alertes sont lues toutes les 5 minutes.

LiA suit ses trams et ses bus environ **deux heures à l’avance** : l’heure estimée et le retard de ces départs sont donnés. Au-delà, ce sont les **horaires théoriques**, marqués « (théorique) ». Les **courses supprimées** et les **arrêts non desservis** sont signalés.

C’est une intégration **cloud** : elle ne contacte que `opendata.transports-lia.fr`, le portail open data de LiA (horaires, temps réel et alertes). Rien d’autre ne quitte votre réseau.

## Prérequis

- Gladys Assistant 5.3.0 ou plus récent.
- Rien d’autre : l’open data de LiA ne demande ni compte ni clé.

## Configuration

| Champ                 | Quoi saisir                                                                                                          |
| --------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Arrêt 1, 2, 3         | Le nom de l’arrêt tel qu’écrit dessus (« Gares », « Hôtel de Ville ») ou l’identifiant d’un quai (« 3959 »).         |
| Ligne                 | Seulement cette ligne : « A », « tram A », « C2 », « 9 », « funiculaire ». Vide : toutes les lignes de l’arrêt.      |
| Direction             | Seulement les destinations qui contiennent ces mots : « Grand Hameau », « La Plage \| Pré Fleuri ». Vide : les deux. |
| Lignes suivies        | Les lignes dont vous suivez le trafic, six au plus : « A, B, C2, FUNI ».                                             |
| Lecture du temps réel | Toutes les 30 secondes, chaque minute, toutes les 2 minutes ou toutes les 5 minutes.                                 |
| Langue des textes     | Noms des appareils, résumés et sorties des scènes. Les noms d’arrêts et les messages trafic restent en français.     |

Un arrêt réunit les quais d’un même nom au même endroit : « Gares » réunit les 14 quais des trams et des bus de la gare. Si le même nom existe à plusieurs endroits (« Mairie », « Centre », « Eglise »), cela fait plusieurs arrêts : saisissez alors l’identifiant d’un de ses quais. Le bouton **Chercher un arrêt** donne les arrêts qui contiennent quelques mots, avec les identifiants de leurs quais et leurs lignes (« Mairie [3428, 3429] → 10 »). Quelques mots suffisent quand un seul arrêt les contient (« hotel ville »). **Tester la connexion** redemande les horaires et lit aussitôt chaque arrêt et chaque ligne.

Une ligne s’écrit comme sur le véhicule : « A », « B », « C1 » à « C8 », « 9 », « 21 »… « tram A » marche aussi ; le funiculaire s’écrit « FUNI » (« funiculaire » marche aussi).

Plus d’arrêts que les trois du formulaire (domicile, travail, école…) : **Ajouter un arrêt** prend les trois mêmes champs — arrêt, ligne, direction — et suit jusqu’à 10 arrêts de plus. **Lister les arrêts** montre tous les arrêts suivis, numérotés ; **Retirer un arrêt** prend ce numéro (ou le nom). Les arrêts ajoutés sont gardés dans la configuration de Gladys, donc dans ses sauvegardes.

## Utilisation

### Appareils

Dans l’onglet **Découvrir**, créez les appareils voulus :

- **LiA \<arrêt\>** : le prochain départ en texte (« A → GRAND HAMEAU · 3 min (+2 min de retard) »), l’attente du prochain départ et du suivant (minutes), et le retard du prochain (minutes, publié seulement quand il est suivi en temps réel) ;
- **LiA tram A**, **LiA ligne C2**, **LiA funiculaire**… : le trafic en texte (« Trafic perturbé : Travaux rue de Paris - Ligne C2 ») et le nombre de messages trafic en cours.

Les destinations sont en capitales, comme LiA les écrit sur ses écrans ; le funiculaire, publié sans destination, affiche son dernier arrêt (« Pl. Thiers »). La nuit, sans départ dans les trois heures, l’appareil donne le premier départ du matin.

### Trafic

LiA publie des **alertes** : un titre, un texte, les lignes ou les arrêts concernés et leurs périodes. L’état d’une ligne vient de sa plus forte alerte en cours : **très perturbé** pour une interruption ou une fermeture, **perturbé** pour une déviation, des arrêts non desservis ou des retards, **info trafic** sinon ; **normal** sans alerte. Une alerte sur un quai compte pour les lignes de ce quai. Une alerte qui commence dans les trois jours est affichée « à venir ». Les messages pour tout le réseau, qui ne nomment ni ligne ni arrêt (« Je monte, je valide », enquêtes de satisfaction), ne changent aucune ligne et ne sont pas affichés. Le code du message que LiA place devant le titre (« C10 ») est retiré.

### Widgets du tableau de bord

![Le widget des départs LiA à Gares et le widget du trafic LiA des trams, du funiculaire et de lignes de bus (illustration générée, pas une capture d’écran)](https://raw.githubusercontent.com/William-De71/gladys-lia-le-havre/main/docs/assets/widgets.fr.png)

- **Départs LiA** : les prochains départs d’un arrêt, en compact. Une ligne par ligne et destination, avec ses deux prochains départs, chacun avec son unité (« 2 min · 12 min » ; l’heure au-delà d’une heure d’attente : « 23:55 · 00:05 »). Un départ d’un autre jour donne son jour (« demain 05:30 ») et s’affiche alors seul. Les courses supprimées dans l’heure et les arrêts non desservis sont affichés (« 5 min · supprimé 17:57 · 25 min ») et passent la ligne en orange, comme un retard de 5 minutes ou plus. Quand une ligne est trop longue, le départ d’après part en premier, puis les suppressions : le prochain départ reste toujours. Le réglage **Trajets affichés** fixe le nombre de lignes. Choisissez un arrêt suivi, ou saisissez n’importe quel arrêt (et une ligne) dans les réglages du widget. Avec **Plusieurs arrêts**, un widget montre plusieurs appareils d’arrêt : ceux d’un même arrêt sont réunis sous son nom ; pour des arrêts différents, chaque arrêt commence par une ligne à son nom.
- **Trafic LiA** : l’état de chaque ligne, puis les alertes en cours et celles des trois prochains jours, avec leur période. Touchez une carte pour le texte complet. Les lignes suivies, celles saisies dans les réglages, ou les deux trams et le funiculaire si vous n’en suivez aucune.

### Scènes

Déclencheurs, une fois par changement (la première lecture sert seulement de référence) :

- **LiA : départ bientôt** : un départ d’un arrêt suivi part dans 2, 3, 5, 10, 15 ou 20 minutes, compté sur son estimation en temps réel.
- **LiA : départ supprimé** : une course de l’heure à venir d’un arrêt suivi est supprimée, ou ne dessert pas l’arrêt.
- **LiA : ligne perturbée** : une ligne suivie devient perturbée ou très perturbée.
- **LiA : fin de perturbation** : plus aucune perturbation en cours sur la ligne.
- **LiA : nouveau message trafic** : LiA publie une alerte sur une ligne suivie, en cours ou à venir.

Chacun donne une phrase toute prête, `{{triggerEvent.data.summary}}`, et ses valeurs (ligne, destination, heure, retard, titre, texte, début et fin…). Les actions **LiA : prochains départs** et **LiA : trafic d’une ligne** renvoient le même genre de valeurs, à mettre dans un message ou à tester dans une condition.

Exemples :

- Quand le tram A vers Grand Hameau part d’Hôtel de Ville dans 10 minutes → passer la lampe de l’entrée en vert.
- Quand un départ de votre arrêt est supprimé, ou que la ligne C2 est déviée → envoyer le résumé sur votre téléphone avant de partir.
- Chaque jour de semaine à 7 h 30 → lire les prochains départs de votre arrêt et les faire annoncer par l’enceinte de la cuisine.

### Transport

Cloud uniquement : les données viennent d’internet. Les horaires une fois par jour, le temps réel de tout le réseau en une requête, les alertes toutes les 5 minutes.

## Dépannage

- **« Inconnu ou ambigu »** : utilisez **Chercher un arrêt**, puis copiez le nom exact ou un identifiant de quai (un nom présent à plusieurs endroits demande un identifiant de quai) ; pour une ligne, son nom comme sur le véhicule (« A », « C2 », « 9 », « FUNI »).
- **« (théorique) » après un départ** : la course est à plus de deux heures, ou LiA ne la suit pas encore ; l’heure est celle des horaires.
- **Aucun départ dans la direction saisie** : les destinations sont celles écrites sur les véhicules (« GRAND HAMEAU », « LA PLAGE », « PRE FLEURI ») ; videz la direction pour toutes les voir.
- **« L’open data du réseau LiA ne répond pas »** : l’intégration réessaie à chaque lecture ; en attendant, les départs viennent des horaires gardés.
- **Pour signaler un problème** : appuyez sur **Diagnostic**, puis copiez les lignes commençant par « LiA diagnostic » de l’onglet Journaux dans une issue GitHub ou une réponse sur le forum, avec les versions de Gladys et de l’intégration.
