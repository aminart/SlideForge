# Historique des versions

## [Non publié]

### Sécurité

- Les schémas SVG libres (écrits par l'IA ou collés à la main) sont assainis par liste blanche : analyse XML côté
  serveur, DOMPurify dans l'interface. Les liens, scripts et ressources externes ne passent plus, même masqués par
  des entités (ex. `javascript&#58;`), ce que le filtrage par expressions régulières laissait passer.

### Modifié

- `studiodock_ia` n'est plus copié dans l'app : il vient du paquet partagé `studiodock-contrat` (Studio Dock).
  Workflow « Mises à jour de la suite » : chaque jour, PR automatique si Night Navy ou ce contrat ont une nouvelle
  version (tests passés, sans changement de version).
### Ajouté

- Workflows GitHub : tests à chaque push, fabrication de l'exe, et release automatique à la fusion d'une PR qui
  change de version (`scripts/bump_version.py`).

## [0.1.0]

- Première version, créée depuis le modèle d'app de la suite Studio Dock.
