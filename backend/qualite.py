"""Contrôles de qualité d'un storyboard, sans IA : chiffres introuvables dans le document, slides trop chargées,
structure de layout incomplète. Ils servent à la relecture automatique et aux alertes affichées dans l'atelier."""
from __future__ import annotations

import bisect
import math
import re
import unicodedata
from functools import lru_cache
from typing import Any, Iterable

import graphiques
import recommandations

MOTS_MAX_SLIDE = 20
MOTS_MAX_TITRE = 9
# Les petits entiers (« 3 leviers », « étape 2 ») ne sont pas vérifiés dans le texte courant, sauf s'ils portent
# une unité ou un multiplicateur (« 7 % », « 3× », « 8 M€ ») : là, c'est bien une donnée.
PETIT_ENTIER_MAX = 10

_ESPACES = "\u00a0\u202f\u2009 "
_NOMBRE = re.compile(
    r"(?<![\w.,])(?P<base>[-+\u2212]?\d+(?:[" + _ESPACES + r"]\d{3}(?!\d))*(?:[.,]\d+)*)"
    r"(?:\s?(?P<mult>k|K|M|Md|Mds|B|bn|Bn|millions?|milliards?|billions?|thousands?|milliers?)\b)?"
    r"(?:\s?(?P<unite>%|€|\$|×))?"
)
_MULTIPLICATEURS = {
    "k": 1e3, "K": 1e3, "thousand": 1e3, "thousands": 1e3, "millier": 1e3, "milliers": 1e3,
    "M": 1e6, "million": 1e6, "millions": 1e6,
    "Md": 1e9, "Mds": 1e9, "B": 1e9, "bn": 1e9, "Bn": 1e9, "milliard": 1e9, "milliards": 1e9,
    "billion": 1e9, "billions": 1e9,
}

MESSAGES = {
    "fr": {
        "chiffre": "Chiffre à vérifier : « {valeur} » n'apparaît pas dans le document.",
        "mots": "Slide chargée : {n} mots visibles ({maxi} au plus).",
        "titre": "Titre long : {n} mots (9 au plus).",
        "contrast": "Le contraste attend exactement 2 éléments « Label : idée ».",
        "three_pillars": "Les trois piliers attendent exactement 3 éléments.",
        "timeline": "La frise attend 3 à 5 étapes.",
        "recommendations": "La liste attend 2 à 5 recommandations.",
        "key_recommendation": "La recommandation clé attend 1 à 4 raisons.",
        "finding_action": "Il faut 2 à 4 constats, chacun avec son action.",
        "scale_bars": "Les barres attendent au moins 2 valeurs.",
        "sparkline_trend": "La courbe attend au moins 2 points.",
        "donut_metric": "La jauge attend un pourcentage.",
        "big_stat": "Le chiffre clé est vide.",
        "column_chart": "Les colonnes attendent au moins 2 valeurs.",
        "versus": "Le face-à-face attend exactement 2 valeurs.",
        "stacked_share": "La répartition attend au moins 2 parts positives.",
        "comparison_table": "Le tableau attend au moins 2 options et 2 critères.",
        "kpi_grid": "Le tableau de bord attend au moins 2 indicateurs.",
        "dual_line": "Les courbes comparées attendent au moins 2 périodes, avec une valeur pour chaque série.",
        "waterfall": "La cascade attend un départ, au moins une variation et une arrivée.",
        "cascade": "La cascade ne tombe pas juste : départ et variations ne donnent pas l'arrivée.",
        "funnel": "L'entonnoir attend au moins 2 étapes, de la plus grande à la plus petite.",
        "scatter_plot": "Le nuage de points attend au moins 3 éléments avec deux mesures chacun.",
        "stacked_columns": "Les colonnes empilées attendent au moins 2 lignes et 2 parties, avec un nombre positif partout.",
        "heatmap": "La carte de chaleur attend au moins 2 lignes et 2 colonnes de chiffres.",
        "retire": "Valeur retirée du graphique : « {valeur} » n'apparaît pas dans le document.",
        "passage": "Passage source introuvable dans le document : il a peut-être été reformulé ou inventé.",
        "citation": "Citation introuvable dans le document : vérifiez qu'elle a bien été dite ou écrite.",
        "auteur": "Auteur ou source à vérifier : « {nom} » n'apparaît pas dans le document.",
        "nom": "Nom à vérifier : « {nom} » n'apparaît pas dans le document.",
    },
    "en": {
        "chiffre": "Check this figure: “{valeur}” does not appear in the document.",
        "mots": "Busy slide: {n} visible words ({maxi} at most).",
        "titre": "Long headline: {n} words (9 at most).",
        "contrast": "Contrast expects exactly 2 “Label: idea” items.",
        "three_pillars": "Three pillars expects exactly 3 items.",
        "timeline": "Timeline expects 3 to 5 steps.",
        "recommendations": "The list expects 2 to 5 recommendations.",
        "key_recommendation": "The key recommendation expects 1 to 4 reasons.",
        "finding_action": "2 to 4 findings are expected, each with its action.",
        "scale_bars": "Bars expect at least 2 values.",
        "sparkline_trend": "The trend line expects at least 2 points.",
        "donut_metric": "The gauge expects a percentage.",
        "big_stat": "The key figure is empty.",
        "column_chart": "Columns expect at least 2 values.",
        "versus": "Head-to-head expects exactly 2 values.",
        "stacked_share": "The breakdown expects at least 2 positive parts.",
        "comparison_table": "The table expects at least 2 options and 2 criteria.",
        "kpi_grid": "The dashboard expects at least 2 indicators.",
        "dual_line": "Compared lines expect at least 2 periods, with a value for each series.",
        "waterfall": "The waterfall expects a start, at least one change and an end.",
        "cascade": "The waterfall does not add up: start and changes do not give the end value.",
        "funnel": "The funnel expects at least 2 steps, from largest to smallest.",
        "scatter_plot": "The scatter plot expects at least 3 items with two measures each.",
        "stacked_columns": "Stacked columns expect at least 2 rows and 2 parts, with a positive number everywhere.",
        "heatmap": "The heatmap expects at least 2 rows and 2 columns of figures.",
        "retire": "Value removed from the chart: “{valeur}” does not appear in the document.",
        "passage": "Source passage not found in the document: it may have been reworded or made up.",
        "citation": "Quote not found in the document: check that it was really said or written.",
        "auteur": "Check the author or source: “{nom}” does not appear in the document.",
        "nom": "Check this name: “{nom}” does not appear in the document.",
    },
}


def langue_courte(langue: str | None) -> str:
    return "en" if (langue or "").strip().lower().startswith("en") else "fr"


def _interpretations(brut: str) -> set[float]:
    """Toutes les lectures plausibles d'un nombre écrit (1 234,5 · 1,234.5 · 1.234 · 3,4)."""
    texte = brut.replace("\u2212", "-")
    for espace in _ESPACES:
        texte = texte.replace(espace, "")
    signe = -1.0 if texte.startswith("-") else 1.0
    texte = texte.lstrip("+-")
    lectures: set[str] = set()
    if "," in texte and "." in texte:
        decimal = "," if texte.rfind(",") > texte.rfind(".") else "."
        millier = "." if decimal == "," else ","
        lectures.add(texte.replace(millier, "").replace(decimal, "."))
    elif "," in texte or "." in texte:
        sep = "," if "," in texte else "."
        if re.fullmatch(r"\d{1,3}(?:" + re.escape(sep) + r"\d{3})+", texte):
            lectures.add(texte.replace(sep, ""))
        if texte.count(sep) == 1:
            lectures.add(texte.replace(sep, "."))
    else:
        lectures.add(texte)
    valeurs: set[float] = set()
    for lecture in lectures:
        try:
            valeurs.add(round(signe * float(lecture), 6))
        except ValueError:
            continue
    return valeurs


def _valeurs_avec_multiplicateur(correspondance: re.Match[str]) -> set[float]:
    mult = correspondance.group("mult")
    valeurs = _interpretations(correspondance.group("base"))
    if mult and mult in _MULTIPLICATEURS:
        valeurs |= {round(v * _MULTIPLICATEURS[mult], 6) for v in valeurs}
    return valeurs


def nombres_du_texte(texte: str) -> set[float]:
    """Index des nombres d'un document : chaque lecture plausible, et chaque suite de chiffres isolée."""
    valeurs: set[float] = set()
    for corr in _NOMBRE.finditer(texte or ""):
        valeurs |= _valeurs_avec_multiplicateur(corr)
    for suite in re.findall(r"\d+", texte or ""):
        valeurs.add(round(float(suite), 6))
    # Valeurs absolues aussi : « baisse de 12 % » couvre « -12 % ».
    valeurs |= {abs(v) for v in valeurs}
    return valeurs


def _nombres_a_verifier(texte: str, ignorer_petits_entiers: bool) -> list[tuple[str, set[float]]]:
    trouves: list[tuple[str, set[float]]] = []
    for corr in _NOMBRE.finditer(texte or ""):
        valeurs = _valeurs_avec_multiplicateur(corr)
        if not valeurs:
            continue
        donnee = bool(corr.group("unite") or corr.group("mult"))
        petit = all(float(v).is_integer() and abs(v) <= PETIT_ENTIER_MAX for v in valeurs)
        if ignorer_petits_entiers and petit and not donnee:
            continue
        trouves.append((corr.group(0).strip(), valeurs))
    return trouves


def _chiffres_significatifs(ecrit: str) -> int:
    """« 1 230 » → 3, « 41,7 % » → 3, « 40 » → 1 : les zéros de tête et de fin ne comptent pas."""
    return len(re.sub(r"\D", "", ecrit).lstrip("0").rstrip("0"))


_TRIES: list[tuple[set[float], list[float]]] = []


def _valeurs_triees(source: set[float]) -> list[float]:
    """Valeurs absolues du document, triées (gardées pour les quelques derniers documents)."""
    for connu, triees in _TRIES:
        if connu is source:
            return triees
    triees = sorted({abs(v) for v in source if v})
    _TRIES.insert(0, (source, triees))
    del _TRIES[4:]
    return triees


def dans_la_source(valeurs: set[float], source: set[float], ecrit: str = "") -> bool:
    """Le nombre figure-t-il dans le document ? Exactement, ou arrondi honnêtement quand il est écrit avec au moins
    2 chiffres significatifs (« 1,23 M€ » pour 1 234 567 €, « 42 % » pour 41,7 %). « 40 » ou « 2× » : exacts."""
    absolus = {abs(v) for v in valeurs}
    if valeurs & source or absolus & source:
        return True
    chiffres = _chiffres_significatifs(ecrit)
    if chiffres < 2:
        return False
    triees = _valeurs_triees(source)
    for valeur in absolus:
        if valeur == 0:
            continue
        # Un nombre du document qui, arrondi à `chiffres` chiffres significatifs, donne `valeur`.
        demi_pas = 0.5 * 10 ** (math.floor(math.log10(valeur)) - chiffres + 1) * (1 + 1e-9)
        debut = bisect.bisect_left(triees, valeur - demi_pas)
        if debut < len(triees) and triees[debut] <= valeur + demi_pas:
            return True
    return False


def valeurs_du_camembert(code: str | None) -> list[str]:
    """Les parts d'un camembert Mermaid (`"Label" : 62`) : des données, vérifiées même petites."""
    return re.findall(r'^\s*"[^"]*"\s*:\s*([-+]?\d+(?:[.,]\d+)?)\s*$', code or "", flags=re.MULTILINE)


def _champ(item: Any, cle: str) -> Any:
    return item.get(cle) if isinstance(item, dict) else getattr(item, cle, None)


def nombres_hors_document(texte: str, source: set[float], ignorer_petits_entiers: bool = False) -> list[str]:
    """Les nombres d'un texte que le document ne contient pas, tels qu'écrits."""
    return [
        brut
        for brut, valeurs in _nombres_a_verifier(texte, ignorer_petits_entiers)
        if not dans_la_source(valeurs, source, brut)
    ]


def valeur_hors_document(valeur: Any, affiche: Any, source: set[float]) -> str | None:
    """La valeur d'un graphique telle qu'affichée, si le document ne la contient pas (sinon None). Le texte affiché
    fait foi (« 1,4 M€ » couvre 1 400 000) ; sans nombre dans le texte affiché, c'est la valeur numérique."""
    affiche = str(affiche or "").strip()
    nombre = isinstance(valeur, (int, float)) and not isinstance(valeur, bool)
    lu = {round(float(valeur), 6)} if nombre else set()
    ecrit = f"{valeur:g}" if nombre else ""
    lus_affiches = _nombres_a_verifier(affiche, False) if affiche else []
    if lus_affiches:
        absents = nombres_hors_document(affiche, source)
        if absents:
            return absents[0]
        # La longueur de la barre vient de `value` : elle doit correspondre au chiffre affiché (ou au document).
        lectures: set[float] = set().union(*(v for _, v in lus_affiches))
        if nombre and not dans_la_source(lu, lectures, ecrit) and not dans_la_source(lu, source, ecrit):
            return ecrit
        return None
    if nombre and not dans_la_source(lu, source, ecrit):
        return ecrit
    return None


def cellules_table(slide: dict[str, Any]) -> tuple[list[str], list[str]]:
    """(en-têtes et critères, cellules de valeurs) d'un tableau comparatif."""
    table = slide.get("table_data") or {}
    colonnes = list(_champ(table, "columns") or [])
    lignes = list(_champ(table, "rows") or [])
    libelles = colonnes + [ligne[0] for ligne in lignes if ligne]
    valeurs = [cellule for ligne in lignes for cellule in ligne[1:]]
    return [str(t) for t in libelles], [str(v) for v in valeurs]


def textes_svg(svg: str) -> list[str]:
    """Le texte visible d'un SVG (contenu des balises text / tspan), sans le balisage ni les coordonnées."""
    return [re.sub(r"<[^>]+>", " ", t) for t in re.findall(r"<text\b[^>]*>(.*?)</text>", svg or "", flags=re.S)]


def chiffres_absents(slide: dict[str, Any], source: set[float] | None) -> list[str]:
    """Chiffres de la slide (texte, données de graphique, notes) introuvables dans le document source.
    `source` vide : le document n'a aucun chiffre, donc tout chiffre est à vérifier ; None : pas de contrôle."""
    if source is None:
        return []
    absents: list[str] = []

    def verifier(texte: str, ignorer_petits: bool) -> None:
        for brut, valeurs in _nombres_a_verifier(texte, ignorer_petits):
            if dans_la_source(valeurs, source, brut):
                continue
            if brut not in absents:
                absents.append(brut)

    def ajouter(brut: str | None) -> None:
        if brut and brut not in absents:
            absents.append(brut)

    verifier(slide.get("stat") or "", False)
    for item in slide.get("chart_data") or []:
        ajouter(valeur_hors_document(_champ(item, "value"), _champ(item, "display_value"), source))
        if _champ(item, "compare_value") is not None:
            ajouter(valeur_hors_document(_champ(item, "compare_value"), _champ(item, "compare_display_value"), source))
    libelles, cellules = cellules_table(slide)
    for cellule in cellules:
        verifier(cellule, False)
    for texte in libelles + list(slide.get("series_labels") or []):
        verifier(texte, True)
    for part in valeurs_du_camembert(slide.get("diagram_code")):
        verifier(part, False)
    verifier(slide.get("diagram_code") or "", True)
    for texte in textes_svg(slide.get("custom_svg") or ""):
        verifier(texte, True)
    pct = slide.get("target_percent")
    if isinstance(pct, (int, float)) and not slide.get("stat"):
        if not dans_la_source({round(float(pct), 6)}, source, f"{pct:g}"):
            texte_pct = f"{pct:g} %"
            if texte_pct not in absents:
                absents.append(texte_pct)
    textes_courants: Iterable[str] = [
        slide.get("kicker") or "",
        slide.get("headline") or "",
        *(slide.get("body_items") or []),
        slide.get("speaker_notes") or "",
    ]
    for texte in textes_courants:
        verifier(texte, True)
    return absents


def mots_visibles(slide: dict[str, Any]) -> int:
    morceaux = [slide.get("kicker") or "", slide.get("headline") or "", slide.get("stat") or ""]
    morceaux += list(slide.get("body_items") or [])
    return sum(1 for mot in " ".join(morceaux).split() if re.search(r"\w", mot))


def _problemes_graphiques(layout: str, donnees: list[Any], table: Any) -> list[str]:
    valeurs = [float(_champ(item, "value") or 0) for item in donnees]
    completes = [item for item in donnees if _champ(item, "compare_value") is not None]
    if layout == "kpi_grid":
        complet = len(donnees) >= 2
    elif layout == "dual_line":
        complet = len(donnees) >= 2 and len(completes) == len(donnees)
    elif layout == "waterfall":
        complet = len(donnees) >= 3
    elif layout == "funnel":
        complet = len(valeurs) >= 2 and valeurs[0] > 0 and valeurs[-1] >= 0 and valeurs == sorted(valeurs, reverse=True)
    elif layout == "scatter_plot":
        complet = len(completes) >= 3
    else:
        donnees_table = {cle: _champ(table or {}, cle) or [] for cle in ("columns", "rows")}
        complet = graphiques.geometrie({"layout": layout, "table_data": donnees_table}) is not None
    return [] if complet else [layout]


def problemes_structure(slide: dict[str, Any]) -> list[str]:
    """Codes de layout incomplet (clés de MESSAGES)."""
    layout = slide.get("layout")
    items = slide.get("body_items") or []
    donnees = slide.get("chart_data") or []
    if layout == "contrast" and len(items) != 2:
        return ["contrast"]
    if layout == "three_pillars" and len(items) != 3:
        return ["three_pillars"]
    if layout == "timeline" and not 3 <= len(items) <= 5:
        return ["timeline"]
    if layout in recommandations.LAYOUTS and not recommandations.complete(slide):
        return [layout]
    if layout == "scale_bars" and len(donnees) < 2:
        return ["scale_bars"]
    if layout == "sparkline_trend" and len(donnees) < 2:
        return ["sparkline_trend"]
    if layout == "column_chart" and len(donnees) < 2:
        return ["column_chart"]
    if layout == "versus" and len(donnees) != 2:
        return ["versus"]
    if layout == "stacked_share" and (
        len(donnees) < 2 or any((_champ(item, "value") or 0) <= 0 for item in donnees)
    ):
        return ["stacked_share"]
    if layout == "comparison_table":
        table = slide.get("table_data") or {}
        colonnes = _champ(table, "columns") or []
        lignes = _champ(table, "rows") or []
        if len(colonnes) < 3 or len(lignes) < 2:
            return ["comparison_table"]
    if layout in graphiques.LAYOUTS:
        return _problemes_graphiques(layout, donnees, slide.get("table_data"))
    if layout == "donut_metric" and slide.get("target_percent") is None and not pourcentage_du_stat(slide.get("stat")):
        return ["donut_metric"]
    if layout == "big_stat" and not (slide.get("stat") or "").strip():
        return ["big_stat"]
    return []


def pourcentage_du_stat(stat: Any) -> float | None:
    """« 78 % » → 78.0 ; rien sans signe % ou sans nombre entre 0 et 100 (« 3,4× » n'est pas un pourcentage)."""
    corr = re.search(r"\d+(?:[.,]\d+)?(?=\s?%)", str(stat or ""))
    if not corr:
        return None
    valeur = float(corr.group(0).replace(",", "."))
    return valeur if 0.0 <= valeur <= 100.0 else None


# --- Vérification des passages, citations et noms (hallucinations sans chiffres) ---

NOMS_MAX_SLIDE = 3
# Mots qui portent une majuscule sans être des noms propres (mois et jours en anglais, pronoms…).
_MAJUSCULES_COURANTES = frozenset(
    "january february march april may june july august september october november december "
    "monday tuesday wednesday thursday friday saturday sunday "
    "the and but this that these those our your their its we you they".split()
)


def _replier(texte: str) -> str:
    """Minuscules, sans accents ni ligatures : « Écoute » et « ecoute » se comparent."""
    decompose = unicodedata.normalize("NFKD", texte or "")
    return "".join(c for c in decompose if not unicodedata.combining(c)).lower().replace("œ", "oe").replace("æ", "ae")


def mots_normalises(texte: str) -> list[str]:
    """Les mots d'un texte, repliés, sans ponctuation, guillemets ni balisage Markdown."""
    return re.findall(r"[^\W_]+", _replier(texte))


def _ngrammes(mots: list[str], n: int) -> set[tuple[str, ...]]:
    return {tuple(mots[i : i + n]) for i in range(len(mots) - n + 1)}


class IndexDocument:
    """Le document source prêt à être interrogé : mots, texte joint et n-grammes (calculés à la demande)."""

    def __init__(self, texte: str) -> None:
        self.mots = mots_normalises(texte)
        self.vocabulaire = set(self.mots)
        self.joint = " " + " ".join(self.mots) + " "
        self._ngrammes: dict[int, set[tuple[str, ...]]] = {}

    def ngrammes(self, n: int) -> set[tuple[str, ...]]:
        if n not in self._ngrammes:
            self._ngrammes[n] = _ngrammes(self.mots, n)
        return self._ngrammes[n]

    def contient_suite(self, mots: list[str]) -> bool:
        return bool(mots) and (" " + " ".join(mots) + " ") in self.joint

    def couverture(self, mots: list[str], n: int) -> float:
        """Part des n-grammes du passage présents dans le document (1.0 = recopié mot pour mot)."""
        if len(mots) < n:
            return 1.0 if self.contient_suite(mots) else 0.0
        grammes = _ngrammes(mots, n)
        return len(grammes & self.ngrammes(n)) / len(grammes)


@lru_cache(maxsize=4)
def index_document(texte: str) -> IndexDocument:
    return IndexDocument(texte)


def passage_retrouve(passage: str, document: IndexDocument) -> bool:
    """Un passage court doit figurer tel quel ; un passage long peut avoir de petites coupes (80 % des 5-grammes)."""
    mots = mots_normalises(passage)
    if not mots:
        return True
    if len(mots) <= 6:
        return document.contient_suite(mots)
    return document.couverture(mots, 5) >= 0.8


def citation_retrouvee(citation: str, document: IndexDocument) -> bool:
    """Une citation peut être un peu raccourcie, mais ses mots doivent se suivre comme dans le document."""
    mots = mots_normalises(citation)
    if not mots:
        return True
    return document.couverture(mots, 3) >= 0.6


def _noms_candidats(texte: str) -> list[str]:
    """Groupes de mots à majuscule hors début de phrase (« Jean Martin ») : des noms propres, le plus souvent."""
    jetons = re.findall(r"[^\W\d_][\w'’\-]*|[.!?:;«»“”\"()\[\]…•–—,]", texte or "")
    groupes: list[list[str]] = []
    courant: list[str] = []
    debut = True

    def majuscule(mot: str) -> bool:
        return len(mot) >= 3 and mot[0].isupper() and _replier(mot) not in _MAJUSCULES_COURANTES

    for jeton in jetons:
        if not re.match(r"[^\W\d_]", jeton):
            if courant:
                groupes.append(courant)
                courant = []
            if jeton in ".!?:;«“\"(…•–—":
                debut = True
            continue
        mot = re.split(r"['’]", jeton)[-1] if re.match(r"^[ldjmnstcqu]['’]", jeton, re.IGNORECASE) else jeton
        mot = mot.strip("-")
        if majuscule(mot) and (not debut or courant):
            courant.append(mot)
        elif courant:
            groupes.append(courant)
            courant = []
        debut = False
    if courant:
        groupes.append(courant)
    return [" ".join(g) for g in groupes]


def noms_absents(textes: Iterable[str], document: IndexDocument) -> list[str]:
    absents: list[str] = []
    for texte in textes:
        for nom in _noms_candidats(texte):
            parties = mots_normalises(nom)
            if parties and not all(p in document.vocabulaire for p in parties) and nom not in absents:
                absents.append(nom)
    return absents


def alertes_sources(slide: dict[str, Any], document: str | None, langue: str = "fr") -> list[str]:
    """Passage source, citation, auteur et noms propres introuvables dans le document. Sans document : rien."""
    if not (document or "").strip():
        return []
    index = index_document(document)
    textes = MESSAGES[langue_courte(langue)]
    alertes: list[str] = []
    extrait = (slide.get("source_excerpt") or "").strip()
    extrait_ok = bool(extrait) and passage_retrouve(extrait, index)
    if extrait and not extrait_ok:
        alertes.append(textes["passage"])

    items = [str(i) for i in (slide.get("body_items") or [])]
    deja: set[str] = set()
    if slide.get("layout") == "quote":
        if not extrait_ok and not citation_retrouvee(slide.get("headline") or "", index):
            alertes.append(textes["citation"])
        if items:
            auteur = items[0]
            premiers = [m for m in re.findall(r"[^\W\d_][\w'’\-]*", auteur) if m[0].isupper() and len(m) >= 3]
            for nom in premiers:
                if not all(p in index.vocabulaire for p in mots_normalises(nom)):
                    alertes.append(textes["auteur"].format(nom=auteur.strip()))
                    deja.update(premiers)
                    break

    # En anglais, les titres prennent souvent des majuscules à chaque mot : seules les notes sont lues.
    if langue_courte(langue) == "en":
        a_lire = [slide.get("speaker_notes") or ""]
    else:
        a_lire = [slide.get("kicker") or "", slide.get("headline") or "", *items, slide.get("speaker_notes") or ""]
    noms = [n for n in noms_absents(a_lire, index) if n not in deja]
    for nom in noms[:NOMS_MAX_SLIDE]:
        alertes.append(textes["nom"].format(nom=nom))
    return alertes


def alertes_slide(
    slide: dict[str, Any], source: set[float] | None, langue: str = "fr", document: str | None = None
) -> list[str]:
    """Alertes lisibles pour une slide : structure, densité, chiffres, passages et noms à vérifier."""
    textes = MESSAGES[langue_courte(langue)]
    alertes = [textes[code] for code in problemes_structure(slide)]
    if slide.get("layout") == "waterfall" and not alertes:
        if graphiques.ecart_cascade([float(_champ(it, "value") or 0) for it in slide.get("chart_data") or []]):
            alertes.append(textes["cascade"])
    if not slide.get("is_appendix"):
        n = mots_visibles(slide)
        maxi = recommandations.MOTS_MAX if slide.get("layout") in recommandations.LAYOUTS else MOTS_MAX_SLIDE
        if n > maxi:
            alertes.append(textes["mots"].format(n=n, maxi=maxi))
        if slide.get("layout") != "quote":
            n_titre = len((slide.get("headline") or "").split())
            if n_titre > MOTS_MAX_TITRE:
                alertes.append(textes["titre"].format(n=n_titre))
    for valeur in chiffres_absents(slide, source):
        alertes.append(textes["chiffre"].format(valeur=valeur))
    alertes += alertes_sources(slide, document, langue)
    return alertes


def lignes_chiffrees(markdown: str, budget: int = 12_000) -> str:
    """Les lignes du document qui contiennent des chiffres : de quoi vérifier les faits sans tout renvoyer."""
    lignes = [ligne.strip() for ligne in (markdown or "").splitlines() if re.search(r"\d", ligne)]
    extrait: list[str] = []
    total = 0
    for ligne in lignes:
        if total + len(ligne) > budget:
            break
        extrait.append(ligne)
        total += len(ligne) + 1
    return "\n".join(extrait)
