"""Graphiques de comparaison (colonnes, face-à-face, répartition, tableau) et garde-fou : aucune valeur de
graphique absente du document."""
import sys
from pathlib import Path

from fastapi.testclient import TestClient

RACINE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE / "backend"))

import main as backend_main  # noqa: E402
import qualite  # noqa: E402

client = TestClient(backend_main.app)

DOCUMENT = """# Ventes par région
Nord : 120 k€ en 2024 et 150 k€ en 2025. Sud : 90 k€ en 2024 et 80 k€ en 2025.
Budget : 45 % marketing, 35 % produit, 20 % support.
Offre A : 12 k€, livrée en 3 mois. Offre B : 18 k€, livrée en 6 mois.
"""
SOURCE = qualite.nombres_du_texte(DOCUMENT)


def _slide(**champs):
    base = {"layout": "column_chart", "headline": "Le Nord tire la croissance", "speaker_notes": ""}
    base.update(champs)
    return backend_main.Slide.model_validate(base)


COLONNES = [
    {"label": "Nord", "value": 150, "display_value": "150 k€", "compare_value": 120, "compare_display_value": "120 k€",
     "highlight": True},
    {"label": "Sud", "value": 80, "display_value": "80 k€", "compare_value": "90 k€"},
]
TABLEAU = {
    "columns": ["Critère", "Offre A", "Offre B"],
    "rows": [["Coût", "12 k€", "18 k€"], ["Délai", "3 mois", "6 mois"], ["Support inclus", "oui", "non"]],
    "highlight_column": 1,
}


def test_modele_seconde_serie_et_tableau():
    slide = _slide(chart_data=COLONNES, series_labels=["2025", "2024", "en trop"], table_data=TABLEAU)
    assert slide.chart_data[1].compare_value == 90.0
    assert slide.chart_data[1].compare_display_value == "90 k€"
    assert slide.chart_data[0].compare_display_value == "120 k€"
    assert slide.series_labels == ["2025", "2024"]
    assert slide.table_data.rows[2] == ["Support inclus", "oui", "non"]

    # Lignes trop courtes complétées, colonne mise en avant hors tableau ignorée.
    table = backend_main.TableData.model_validate({"columns": ["C", "A", "B"], "rows": [["Coût", "1"]], "highlight_column": 7})
    assert table.rows == [["Coût", "1", ""]] and table.highlight_column is None
    assert _slide(table_data="pas un tableau").table_data is None


def test_structure_des_nouveaux_layouts():
    deux = [{"label": "A", "value": 1}, {"label": "B", "value": 2}]
    assert qualite.problemes_structure({"layout": "versus", "chart_data": deux}) == []
    assert qualite.problemes_structure({"layout": "versus", "chart_data": deux[:1]}) == ["versus"]
    assert qualite.problemes_structure({"layout": "column_chart", "chart_data": deux}) == []
    assert qualite.problemes_structure({"layout": "stacked_share", "chart_data": [*deux, {"label": "C", "value": 0}]}) == [
        "stacked_share"
    ]
    assert qualite.problemes_structure({"layout": "comparison_table", "table_data": TABLEAU}) == []
    assert qualite.problemes_structure({"layout": "comparison_table", "table_data": {"columns": ["C", "A"], "rows": []}}) == [
        "comparison_table"
    ]


def test_chiffres_verifies_dans_series_tableau_et_schemas():
    slide = _slide(
        chart_data=[{"label": "Nord", "value": 150, "display_value": "150 k€", "compare_value": 133}],
        table_data={"columns": ["Critère", "A", "B"], "rows": [["Coût", "12 k€", "27 k€"], ["Délai", "3 mois", "6 mois"]]},
        diagram_code='pie title Budget\n  "Marketing" : 45\n  "Autre" : 64',
        custom_svg='<svg viewBox="0 0 800 450"><text x="10" y="20">Gain 77 %</text></svg>',
    ).model_dump()
    assert qualite.chiffres_absents(slide, SOURCE) == ["133", "27 k€", "64", "77 %"]


def test_valeurs_inventees_retirees_du_graphique():
    slide = _slide(
        chart_data=[*COLONNES, {"label": "Est", "value": 61, "display_value": "61 k€", "compare_value": 70}],
        series_labels=["2025", "2024"],
    )
    nettoyee, retirees = backend_main._ecarter_valeurs_slide(slide, SOURCE)
    assert retirees == ["61 k€"]
    assert [it.label for it in nettoyee.chart_data] == ["Nord", "Sud"]
    # La seconde série reste complète pour Nord et Sud : elle est gardée.
    assert [it.compare_value for it in nettoyee.chart_data] == [120.0, 90.0]
    assert nettoyee.layout == "column_chart"


def test_seconde_serie_incomplete_retiree_en_entier():
    slide = _slide(
        chart_data=[COLONNES[0], {"label": "Sud", "value": 80, "display_value": "80 k€", "compare_value": 95}],
        series_labels=["2025", "2024"],
    )
    nettoyee, retirees = backend_main._ecarter_valeurs_slide(slide, SOURCE)
    assert retirees == ["95"]
    assert all(it.compare_value is None for it in nettoyee.chart_data)
    assert nettoyee.series_labels == ["2025"] and len(nettoyee.chart_data) == 2


def test_graphique_sans_valeur_du_document_repasse_en_texte():
    slide = _slide(
        layout="versus",
        chart_data=[{"label": "Nous", "value": 64}, {"label": "Marché", "value": 51}],
        body_items=["Avant : lent", "Après : rapide"],
    )
    nettoyee, retirees = backend_main._ecarter_valeurs_slide(slide, SOURCE)
    assert retirees == ["64", "51"] and nettoyee.layout == "contrast"


def test_cellule_inventee_remplacee_et_signalee_dans_la_revue():
    board = backend_main.Storyboard(
        slides=[
            _slide(layout="hero_title", headline="Bilan"),
            _slide(
                layout="comparison_table",
                table_data={**TABLEAU, "rows": [["Coût", "12 k€", "21 k€"], ["Délai", "3 mois", "6 mois"]]},
            ),
            _slide(layout="takeaway", headline="Choisissons A"),
        ]
    )
    resultat = backend_main._ecarter_valeurs_inventees(board, SOURCE, "fr")
    assert resultat.slides[1].table_data.rows[0] == ["Coût", "12 k€", "—"]
    assert resultat.review == [
        "Slide 2 : Valeur retirée du graphique : « 21 k€ » n'apparaît pas dans le document."
    ]
    # Rien d'inventé : rien ne change.
    assert backend_main._ecarter_valeurs_inventees(resultat, SOURCE, "fr") is resultat


def test_rendu_des_quatre_comparaisons():
    slides = [
        {"layout": "column_chart", "headline": "Le Nord accélère", "chart_data": COLONNES, "series_labels": ["2025", "2024"]},
        {"layout": "versus", "headline": "B coûte plus cher", "chart_data": [
            {"label": "Offre A", "value": 12, "display_value": "12 k€"},
            {"label": "Offre B", "value": 18, "display_value": "18 k€", "highlight": True},
        ]},
        {"layout": "stacked_share", "headline": "Le marketing domine", "chart_data": [
            {"label": "Marketing", "value": 45, "display_value": "45 %", "highlight": True},
            {"label": "Produit", "value": 35, "display_value": "35 %"},
            {"label": "Support", "value": 20, "display_value": "20 %"},
        ]},
        {"layout": "comparison_table", "headline": "A l'emporte", "table_data": TABLEAU},
    ]
    r = client.post("/api/render", json={"title": "Comparaisons", "slides": slides})
    assert r.status_code == 200, r.text
    html = r.text
    assert "Données à ajouter" not in html
    assert html.count('class="column-group') == 2 and "--col-h: 100.0%" in html and "--col-h: 53.33%" in html
    assert '<i class="serie-0"></i>2024' in html and '<i class="serie-1"></i>2025' in html
    assert html.count('class="versus-card') == 2 and "--bar-w: 66.67%" in html
    assert "--seg-w: 45.0%" in html and "--seg-w: 20.0%" in html
    assert '<th scope="col" class="is-highlight">Offre A</th>' in html
    assert 'class="cell-yes"' in html and 'class="cell-no"' in html

    memo = client.post("/api/render/memo", json={"title": "Comparaisons", "slides": slides})
    assert memo.status_code == 200, memo.text
    assert "Nord : 120 k€ → 150 k€" in memo.text and "Offre A · Offre B" in memo.text


def test_rendu_sans_donnees_affiche_un_emplacement():
    slides = [{"layout": "versus", "headline": "Face à face", "chart_data": []}]
    html = client.post("/api/render", json={"title": "Vide", "slides": slides}).text
    assert "Données à ajouter" in html and 'class="versus-card' not in html
