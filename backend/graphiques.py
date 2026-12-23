"""Géométrie des slides de données : tableau de bord, courbes comparées, cascade, entonnoir, colonnes empilées,
carte de chaleur et nuage de points.

Le studio dessine les mêmes graphiques dans frontend/src/GraphiquesDonnees.tsx, avec la même feuille de style
(templates/graphiques_donnees.css) : tout changement de calcul se fait dans les deux fichiers.
Les positions sont en % du cadre du graphique. Sans données suffisantes, rien n'est calculé (None).
"""
from __future__ import annotations

import re
from typing import Any

LAYOUTS_POINTS = ("kpi_grid", "dual_line", "waterfall", "funnel", "scatter_plot")
LAYOUTS_TABLE = ("stacked_columns", "heatmap")
LAYOUTS = LAYOUTS_POINTS + LAYOUTS_TABLE

NIVEAUX_CHALEUR = 5

_NOMBRE_CELLULE = re.compile(
    r"([-+\u2212]?\d+(?:[\u00a0\u202f\u2009 ]\d{3}(?!\d))*(?:[.,]\d+)*)"
    r"(?:\s?(milliards?|millions?|milliers?|Mds?|bn|Bn|B|k|K|M)(?![A-Za-zÀ-ÿ]))?"
)


def nombre_cellule(texte: Any) -> float | None:
    """Le nombre d'une cellule de tableau, unité comprise : « 1,2 M€ » → 1 200 000, « 1 200 » → 1 200."""
    corr = _NOMBRE_CELLULE.search(str(texte or ""))
    if not corr:
        return None
    base = re.sub(r"[\u00a0\u202f\u2009 ]", "", corr.group(1)).replace("\u2212", "-")
    mult = corr.group(2) or ""
    if "," in base and "." in base:
        decimale = max(base.rfind(","), base.rfind("."))
        base = re.sub(r"[.,]", "", base[:decimale]) + "." + base[decimale + 1 :]
    elif len(re.findall(r"[.,]", base)) > 1 or (not mult and re.fullmatch(r"[-+]?[1-9]\d{0,2}[.,]\d{3}", base)):
        base = re.sub(r"[.,]", "", base)  # séparateur de milliers
    base = base.replace(",", ".")
    minuscule = mult.lower()
    if minuscule == "k" or minuscule.startswith("millier"):
        facteur = 1e3
    elif mult == "M" or minuscule.startswith("million"):
        facteur = 1e6
    else:
        facteur = 1e9 if mult else 1.0
    return float(base) * facteur


def ecart_cascade(valeurs: list[float]) -> float:
    """Ce qu'il manque pour que départ + variations = arrivée ; 0 si le compte est bon, aux arrondis près."""
    if len(valeurs) < 3:
        return 0.0
    ecart = valeurs[-1] - sum(valeurs[:-1])
    tolerance = max(abs(v) for v in valeurs) * 0.01 + 1e-9
    return 0.0 if abs(ecart) <= tolerance else ecart


def valeurs_table(table: dict[str, Any]) -> list[list[float | None]]:
    return [[nombre_cellule(c) for c in ligne[1:]] for ligne in table.get("rows") or []]


def _texte(valeur: float) -> str:
    return f"{int(valeur)}" if float(valeur).is_integer() else f"{valeur:g}"


def _affiche(item: dict[str, Any]) -> str:
    return item.get("display_value") or _texte(float(item.get("value") or 0))


def _affiche_ref(item: dict[str, Any]) -> str:
    return item.get("compare_display_value") or _texte(float(item["compare_value"]))


def _commun(item: dict[str, Any], idx: int) -> dict[str, Any]:
    return {
        "label": item.get("label") or "",
        "display_value": _affiche(item),
        "highlight": bool(item.get("highlight")),
        "explanation": item.get("explanation") or "",
        "delay_s": round(0.1 + idx * 0.09, 2),
    }


def _kpi(items: list[dict[str, Any]], series: list[str]) -> dict[str, Any] | None:
    items = items[:6]
    if len(items) < 2:
        return None
    cartes = []
    for idx, it in enumerate(items):
        carte = _commun(it, idx)
        longueur = len(carte["display_value"])
        carte["taille"] = "grand" if longueur <= 6 else "moyen" if longueur <= 10 else "petit"
        carte["reference"] = ""
        if it.get("compare_value") is not None:
            valeur, ref = float(it.get("value") or 0), float(it["compare_value"])
            carte["reference"] = _affiche_ref(it)
            carte["sens"] = "▲" if valeur > ref else "▼" if valeur < ref else "="
        cartes.append(carte)
    return {
        "cartes": cartes,
        "colonnes": 3 if len(items) in (3, 5, 6) else 2,
        "nom_reference": series[1] if len(series) > 1 else "",
    }


def _courbes(items: list[dict[str, Any]], series: list[str]) -> dict[str, Any] | None:
    items = items[:8]
    if len(items) < 2 or any(it.get("compare_value") is None for it in items):
        return None
    a = [float(it.get("value") or 0) for it in items]
    b = [float(it["compare_value"]) for it in items]
    mini, maxi = min(a + b), max(a + b)
    etendue = (maxi - mini) or abs(maxi) or 1.0
    pas = 86.0 / (len(items) - 1)

    def y(v: float) -> float:
        return round(88.0 - (v - mini) / etendue * 74.0, 2)

    points = []
    for idx, it in enumerate(items):
        point = _commun(it, idx)
        point.update(
            x=round(7.0 + idx * pas, 2),
            y=y(a[idx]),
            y_ref=y(b[idx]),
            reference=_affiche_ref(it),
            dessus=a[idx] >= b[idx],
        )
        points.append(point)

    def trace(cle: str) -> str:
        d = f"M {points[0]['x']} {points[0][cle]}"
        for p0, p1 in zip(points, points[1:]):
            cx = round((p0["x"] + p1["x"]) / 2, 2)
            d += f" C {cx} {p0[cle]}, {cx} {p1[cle]}, {p1['x']} {p1[cle]}"
        return d

    return {
        "points": points,
        "trace": trace("y"),
        "trace_ref": trace("y_ref"),
        "largeur": round(min(pas, 14.0), 2),
        "series": series if len(series) > 1 and all(series) else [],
    }


def _cascade(items: list[dict[str, Any]]) -> dict[str, Any] | None:
    if len(items) < 3:
        return None
    valeurs = [float(it.get("value") or 0) for it in items]
    bornes: list[tuple[float, float]] = []
    niveau = 0.0
    for idx, v in enumerate(valeurs):
        depart = 0.0 if idx in (0, len(valeurs) - 1) else niveau
        niveau = depart + v
        bornes.append((depart, niveau))
    bas = min(0.0, *(min(b) for b in bornes))
    haut = max(0.0, *(max(b) for b in bornes))
    etendue = (haut - bas) or 1.0
    # 10 % libres en haut pour le chiffre posé sur la barre la plus haute.
    echelle = 90.0 / etendue
    barres = []
    for idx, (it, (depart, arrivee)) in enumerate(zip(items, bornes)):
        barre = _commun(it, idx)
        total = idx in (0, len(items) - 1)
        if not total and not re.match(r"[-+\u2212]", barre["display_value"]):
            barre["display_value"] = ("+" if valeurs[idx] >= 0 else "\u2212") + barre["display_value"]
        barre.update(
            genre="total" if total else "hausse" if valeurs[idx] >= 0 else "baisse",
            bas=round((min(depart, arrivee) - bas) * echelle, 2),
            hauteur=round(max(0.6, abs(arrivee - depart) * echelle), 2),
            niveau=round((arrivee - bas) * echelle, 2),
        )
        barres.append(barre)
    return {"barres": barres, "zero": round(-bas * echelle, 2)}


def _entonnoir(items: list[dict[str, Any]]) -> dict[str, Any] | None:
    items = items[:6]
    valeurs = [float(it.get("value") or 0) for it in items]
    if len(items) < 2 or min(valeurs) < 0 or max(valeurs) <= 0:
        return None
    largeurs = [round(max(6.0, v / max(valeurs) * 100.0), 2) for v in valeurs]
    un_fort = any(it.get("highlight") for it in items)
    etapes = []
    for idx, it in enumerate(items):
        etape = _commun(it, idx)
        suivante = largeurs[idx + 1] if idx + 1 < len(items) else largeurs[idx]
        etape["haut"] = round((100.0 - largeurs[idx]) / 2, 2)
        etape["bas"] = round((100.0 - min(suivante, largeurs[idx])) / 2, 2)
        etape["plein"] = etape["highlight"] or not un_fort
        etapes.append(etape)
    return {"etapes": etapes}


def _places_nuage(points: list[dict[str, Any]]) -> None:
    """Pose chaque libellé à droite, à gauche, dessous ou dessus de son point, sans chevauchement si possible.
    Calcul sur un cadre de 1000 × 360, proche de la taille réelle."""

    def chevauche(p: tuple[float, ...], q: tuple[float, ...]) -> bool:
        return p[0] < q[2] and q[0] < p[2] and p[1] < q[3] and q[1] < p[3]

    centres = [(p["x"] * 10, p["y"] * 3.6) for p in points]
    occupes = [(x - 11, y - 11, x + 11, y + 11) for x, y in centres]
    for idx, (point, (x, y)) in enumerate(zip(points, centres)):
        largeur = max(len(point["label"]) * 10.5, len(point["valeurs"]) * 9.5)
        boites = {
            "droite": (x + 14, y - 23, x + 14 + largeur, y + 23),
            "gauche": (x - 14 - largeur, y - 23, x - 14, y + 23),
            "dessous": (x - largeur / 2, y + 13, x + largeur / 2, y + 59),
            "dessus": (x - largeur / 2, y - 59, x + largeur / 2, y - 13),
        }
        autres = occupes[:idx] + occupes[idx + 1 :]
        place = next(
            (
                nom
                for nom, b in boites.items()
                if b[0] >= 0 and b[2] <= 1000 and b[1] >= 0 and b[3] <= 360 and not any(chevauche(b, o) for o in autres)
            ),
            "droite" if x < 600 else "gauche",
        )
        point["place"] = place
        occupes.append(boites[place])


def _nuage(items: list[dict[str, Any]], series: list[str]) -> dict[str, Any] | None:
    items = [it for it in items[:10] if it.get("compare_value") is not None]
    if len(items) < 3:
        return None

    def position(cle: str) -> list[float]:
        valeurs = [float(it.get(cle) or 0) for it in items]
        mini, maxi = min(valeurs), max(valeurs)
        if maxi == mini:
            return [50.0] * len(valeurs)
        return [10.0 + (v - mini) / (maxi - mini) * 80.0 for v in valeurs]

    xs, ys = position("value"), position("compare_value")
    points = []
    for rang, it in enumerate(items):
        point = _commun(it, rang)
        point.update(x=round(xs[rang], 2), y=round(100.0 - ys[rang], 2), valeurs=f"{_affiche(it)} · {_affiche_ref(it)}")
        points.append(point)
    _places_nuage(points)
    return {"points": points, "axe_x": series[0] if series else "", "axe_y": series[1] if len(series) > 1 else ""}


def _explication(table: dict[str, Any], i: int, j: int) -> str:
    explications = table.get("explanations") or []
    return explications[i][j] if i < len(explications) and j < len(explications[i]) else ""


def _colonnes_empilees(table: dict[str, Any]) -> dict[str, Any] | None:
    colonnes, lignes = table.get("columns") or [], table.get("rows") or []
    valeurs = valeurs_table(table)
    if len(colonnes) < 3 or len(lignes) < 2 or any(v is None or v < 0 for ligne in valeurs for v in ligne):
        return None
    maxi = max(sum(v or 0 for v in ligne) for ligne in valeurs)
    if maxi <= 0:
        return None
    forte = table.get("highlight_column")
    # La partie mise en avant prend la couleur principale (ton 0) ; les autres se partagent les suivantes.
    ordre = [j for j in range(1, len(colonnes)) if j == forte] + [j for j in range(1, len(colonnes)) if j != forte]
    tons = {j: rang for rang, j in enumerate(ordre)}
    piles = []
    for i, ligne in enumerate(lignes):
        segments = []
        for j in range(1, len(colonnes)):
            hauteur = (valeurs[i][j - 1] or 0) / maxi * 100.0
            if hauteur <= 0:
                continue
            segments.append(
                {
                    "label": f"{ligne[0]} · {colonnes[j]}",
                    "display_value": ligne[j],
                    "hauteur": round(hauteur, 2),
                    "ton": tons[j],
                    "taille": "" if hauteur >= 9 else "serre" if hauteur >= 5 else "cache",
                    "explanation": _explication(table, i, j),
                }
            )
        piles.append({"label": ligne[0], "segments": segments, "delay_s": round(0.1 + i * 0.09, 2)})
    return {"piles": piles, "legende": [{"label": colonnes[j], "ton": tons[j]} for j in range(1, len(colonnes))]}


def _chaleur(table: dict[str, Any]) -> dict[str, Any] | None:
    colonnes, lignes = table.get("columns") or [], table.get("rows") or []
    valeurs = valeurs_table(table)
    connues = [(v, lignes[i][j + 1]) for i, ligne in enumerate(valeurs) for j, v in enumerate(ligne) if v is not None]
    if len(colonnes) < 3 or len(lignes) < 2 or len(connues) < 4:
        return None
    mini, maxi = min(connues, key=lambda c: c[0]), max(connues, key=lambda c: c[0])
    etendue = maxi[0] - mini[0]

    def niveau(v: float | None) -> int | None:
        if v is None:
            return None
        if etendue <= 0:
            return NIVEAUX_CHALEUR // 2
        return min(NIVEAUX_CHALEUR - 1, int((v - mini[0]) / etendue * NIVEAUX_CHALEUR))

    rangees = [
        {
            "label": ligne[0],
            "cellules": [
                {
                    "display_value": ligne[j + 1],
                    "niveau": niveau(v),
                    "explanation": _explication(table, i, j + 1),
                    "libelle": f"{ligne[0]} · {colonnes[j + 1]}",
                }
                for j, v in enumerate(valeurs[i])
            ],
        }
        for i, ligne in enumerate(lignes)
    ]
    return {
        "coin": colonnes[0],
        "colonnes": colonnes[1:],
        "rangees": rangees,
        "mini": mini[1],
        "maxi": maxi[1],
        "niveaux": list(range(NIVEAUX_CHALEUR)),
    }


def geometrie(slide: dict[str, Any]) -> dict[str, Any] | None:
    """Ce que le gabarit graphiques_donnees.html dessine pour cette slide, ou None sans données suffisantes."""
    layout = slide.get("layout")
    items = slide.get("chart_data") or []
    series = [str(s).strip() for s in slide.get("series_labels") or []]
    table = slide.get("table_data") or {}
    if layout == "kpi_grid":
        return _kpi(items, series)
    if layout == "dual_line":
        return _courbes(items, series)
    if layout == "waterfall":
        return _cascade(items)
    if layout == "funnel":
        return _entonnoir(items)
    if layout == "scatter_plot":
        return _nuage(items, series)
    if layout == "stacked_columns":
        return _colonnes_empilees(table)
    if layout == "heatmap":
        return _chaleur(table)
    return None
