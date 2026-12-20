"""Contrôles de qualité d'un storyboard, sans IA : chiffres introuvables dans le document, slides trop chargées,
structure de layout incomplète. Ils servent à la relecture automatique et aux alertes affichées dans l'atelier."""
from __future__ import annotations

import re
from typing import Any, Iterable

MOTS_MAX_SLIDE = 20
MOTS_MAX_TITRE = 9
# Les petits entiers (« 3 leviers », « étape 2 ») ne sont pas vérifiés dans le texte courant.
PETIT_ENTIER_MAX = 10

_ESPACES = "\u00a0\u202f\u2009 "
_NOMBRE = re.compile(
    r"(?<![\w.,])(?P<base>[-+\u2212]?\d+(?:[" + _ESPACES + r"]\d{3}(?!\d))*(?:[.,]\d+)*)"
    r"(?:\s?(?P<mult>k|K|M|Md|Mds|B|bn|Bn|millions?|milliards?|billions?|thousands?|milliers?)\b)?"
    r"(?:\s?(?:%|€|\$|×))?"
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
        "mots": "Slide chargée : {n} mots visibles (20 au plus).",
        "titre": "Titre long : {n} mots (9 au plus).",
        "contrast": "Le contraste attend exactement 2 éléments « Label : idée ».",
        "three_pillars": "Les trois piliers attendent exactement 3 éléments.",
        "timeline": "La frise attend 3 à 5 étapes.",
        "scale_bars": "Les barres attendent au moins 2 valeurs.",
        "sparkline_trend": "La courbe attend au moins 2 points.",
        "donut_metric": "La jauge attend un pourcentage.",
        "big_stat": "Le chiffre clé est vide.",
    },
    "en": {
        "chiffre": "Check this figure: “{valeur}” does not appear in the document.",
        "mots": "Busy slide: {n} visible words (20 at most).",
        "titre": "Long headline: {n} words (9 at most).",
        "contrast": "Contrast expects exactly 2 “Label: idea” items.",
        "three_pillars": "Three pillars expects exactly 3 items.",
        "timeline": "Timeline expects 3 to 5 steps.",
        "scale_bars": "Bars expect at least 2 values.",
        "sparkline_trend": "The trend line expects at least 2 points.",
        "donut_metric": "The gauge expects a percentage.",
        "big_stat": "The key figure is empty.",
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
        if ignorer_petits_entiers and all(float(v).is_integer() and abs(v) <= PETIT_ENTIER_MAX for v in valeurs):
            continue
        trouves.append((corr.group(0).strip(), valeurs))
    return trouves


def chiffres_absents(slide: dict[str, Any], source: set[float] | None) -> list[str]:
    """Chiffres de la slide (texte, données de graphique, notes) introuvables dans le document source.
    `source` vide : le document n'a aucun chiffre, donc tout chiffre est à vérifier ; None : pas de contrôle."""
    if source is None:
        return []
    absents: list[str] = []

    def verifier(texte: str, ignorer_petits: bool) -> None:
        for brut, valeurs in _nombres_a_verifier(texte, ignorer_petits):
            if valeurs & source or {abs(v) for v in valeurs} & source:
                continue
            if brut not in absents:
                absents.append(brut)

    verifier(slide.get("stat") or "", False)
    for item in slide.get("chart_data") or []:
        valeur = item.get("value") if isinstance(item, dict) else getattr(item, "value", None)
        affiche = item.get("display_value") if isinstance(item, dict) else getattr(item, "display_value", "")
        if affiche:
            verifier(str(affiche), False)
        elif isinstance(valeur, (int, float)) and round(float(valeur), 6) not in source:
            texte_valeur = f"{valeur:g}"
            if texte_valeur not in absents:
                absents.append(texte_valeur)
    pct = slide.get("target_percent")
    if isinstance(pct, (int, float)) and not slide.get("stat"):
        if round(float(pct), 6) not in source:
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
    if layout == "scale_bars" and len(donnees) < 2:
        return ["scale_bars"]
    if layout == "sparkline_trend" and len(donnees) < 2:
        return ["sparkline_trend"]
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


def alertes_slide(slide: dict[str, Any], source: set[float] | None, langue: str = "fr") -> list[str]:
    """Alertes lisibles pour une slide : structure, densité, chiffres à vérifier."""
    textes = MESSAGES[langue_courte(langue)]
    alertes = [textes[code] for code in problemes_structure(slide)]
    if not slide.get("is_appendix"):
        n = mots_visibles(slide)
        if n > MOTS_MAX_SLIDE:
            alertes.append(textes["mots"].format(n=n))
        if slide.get("layout") != "quote":
            n_titre = len((slide.get("headline") or "").split())
            if n_titre > MOTS_MAX_TITRE:
                alertes.append(textes["titre"].format(n=n_titre))
    for valeur in chiffres_absents(slide, source):
        alertes.append(textes["chiffre"].format(valeur=valeur))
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
