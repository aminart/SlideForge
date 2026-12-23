"""Slides de données (tableau de bord, courbes comparées, cascade, entonnoir, nuage, colonnes empilées, chaleur) :
géométrie, contrôles, retrait des valeurs inventées et rendu."""
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

RACINE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE / "backend"))

import graphiques  # noqa: E402
import main as backend_main  # noqa: E402
import qualite  # noqa: E402

client = TestClient(backend_main.app)


def _item(label, value, display="", compare=None, **autres):
    return {"label": label, "value": value, "display_value": display, "compare_value": compare, **autres}


TABLE = {
    "columns": ["Année", "Conseil", "Logiciel"],
    "rows": [["2024", "900 k€", "300 k€"], ["2025", "1,2 M€", "800 k€"]],
    "highlight_column": 2,
}
SLIDES = {
    "kpi_grid": {"chart_data": [_item("Clients", 480, "480", 410), _item("Délai", 4, "4 j")], "series_labels": ["2025", "2024"]},
    "dual_line": {"chart_data": [_item("T1", 20, "", 24), _item("T2", 32, "", 28), _item("T3", 45, "", 30)], "series_labels": ["Nous", "Marché"]},
    "waterfall": {"chart_data": [_item("2024", 100), _item("Ventes", 45), _item("Coûts", "\u221225 k€"), _item("2025", 120)]},
    "funnel": {"chart_data": [_item("Visites", 1000), _item("Essais", 450), _item("Clients", 180)]},
    "scatter_plot": {"chart_data": [_item("A", 10, "10 €", 40), _item("B", 25, "25 €", 85), _item("C", 40, "40 €", 30)], "series_labels": ["Prix", "Note"]},
    "stacked_columns": {"table_data": TABLE},
    "heatmap": {"table_data": TABLE},
}


def _slide(layout, **champs):
    return backend_main.Slide.model_validate({"layout": layout, "headline": "Titre", **SLIDES[layout], **champs})


def _geometrie(layout, **champs):
    return graphiques.geometrie(_slide(layout, **champs).model_dump())


@pytest.mark.parametrize(
    "texte, attendu",
    [
        ("1,2 M€", 1_200_000), ("900 k€", 900_000), ("1 200", 1200), ("1,200", 1200), ("0.125", 0.125), ("12.5 %", 12.5),
        ("1.234.567", 1_234_567), ("1,234.5", 1234.5), ("\u221212", -12), ("3 mois", 3), ("15x", 15), ("2 Mds", 2e9), ("—", None),
    ],
)
def test_nombre_d_une_cellule(texte, attendu):
    assert graphiques.nombre_cellule(texte) == attendu


def test_cascade_enchaine_les_variations():
    barres = _geometrie("waterfall")["barres"]
    assert [b["genre"] for b in barres] == ["total", "hausse", "baisse", "total"]
    # 145 est le sommet (90 %) ; la baisse part de là et l'arrivée retombe sur le même niveau.
    assert barres[1]["bas"] == pytest.approx(barres[0]["hauteur"]) and barres[1]["niveau"] == 90
    assert barres[2]["bas"] == pytest.approx(barres[3]["hauteur"])
    assert [b["display_value"] for b in barres] == ["100", "+45", "-25", "120"]
    negatif = _geometrie("waterfall", chart_data=[_item("A", 10), _item("B", -30), _item("C", -20)])
    assert negatif["zero"] == pytest.approx(60) and negatif["barres"][2]["bas"] == 0


def test_cascade_qui_ne_tombe_pas_juste_est_signalee_mais_gardee():
    slide = _slide("waterfall", chart_data=[_item("2024", 100), _item("Ventes", 45), _item("2025", 120)]).model_dump()
    assert qualite.problemes_structure(slide) == []
    assert qualite.MESSAGES["fr"]["cascade"] in qualite.alertes_slide(slide, None)
    assert qualite.MESSAGES["fr"]["cascade"] not in qualite.alertes_slide(_slide("waterfall").model_dump(), None)


def test_colonnes_empilees_lisent_les_unites():
    geom = _geometrie("stacked_columns")
    assert [s["hauteur"] for s in geom["piles"][0]["segments"]] == [45.0, 15.0]
    assert [s["hauteur"] for s in geom["piles"][1]["segments"]] == [60.0, 40.0]
    # La partie mise en avant prend la couleur principale.
    assert geom["legende"] == [{"label": "Conseil", "ton": 1}, {"label": "Logiciel", "ton": 0}]


def test_chaleur_du_plus_petit_au_plus_grand():
    geom = _geometrie("heatmap", table_data={**TABLE, "rows": [["Nord", "10", "—"], ["Sud", "55", "100"], ["Est", "30", "80"]]})
    assert [[c["niveau"] for c in r["cellules"]] for r in geom["rangees"]] == [[0, None], [2, 4], [1, 3]]
    assert (geom["mini"], geom["maxi"]) == ("10", "100")


def test_nuage_sans_libelles_superposes():
    points = _geometrie("scatter_plot", chart_data=[_item("Alpha", 10, "", 40), _item("Bravo", 10.5, "", 41), _item("C", 60, "", 90)])["points"]
    assert points[0]["place"] != points[1]["place"]
    assert points[2]["place"] == "droite" or points[2]["x"] == 90


@pytest.mark.parametrize("layout", graphiques.LAYOUTS)
def test_structure_complete_ou_signalee(layout):
    assert qualite.problemes_structure(_slide(layout).model_dump()) == []
    vide = _slide(layout, chart_data=[], table_data=None).model_dump()
    assert qualite.problemes_structure(vide) == [layout]
    assert graphiques.geometrie(vide) is None
    for langue in ("fr", "en"):
        assert layout in qualite.MESSAGES[langue]


def test_structures_incoherentes():
    def probleme(layout, **champs):
        return qualite.problemes_structure(_slide(layout, **champs).model_dump())

    assert probleme("funnel", chart_data=[_item("A", 10), _item("B", 20)]) == ["funnel"]
    assert probleme("dual_line", chart_data=[_item("A", 10, "", 1), _item("B", 20)]) == ["dual_line"]
    assert probleme("stacked_columns", table_data={**TABLE, "rows": [["2024", "1", "—"], ["2025", "2", "3"]]}) == ["stacked_columns"]


def test_valeur_inventee_retiree_sans_fausser_le_graphique():
    def ecarter(layout, document, **champs):
        return backend_main._ecarter_valeurs_slide(_slide(layout, **champs), qualite.nombres_du_texte(document))

    # Cascade : une variation manquante fausserait la suite, les chiffres restants passent en tableau de bord.
    slide, retirees = ecarter("waterfall", "100 en 2024, 120 en 2025, ventes +45")
    assert slide.layout == "kpi_grid" and len(slide.chart_data) == 3 and retirees
    # Tableau de bord : seule la référence inventée disparaît.
    slide, retirees = ecarter("kpi_grid", "480 clients, 4 j")
    assert slide.layout == "kpi_grid" and retirees == ["410"]
    assert slide.chart_data[0].compare_value is None and len(slide.chart_data) == 2
    # Nuage : le point sans ses deux mesures part, et deux points ne font pas un nuage.
    slide, retirees = ecarter("scatter_plot", "10 € 40, 25 € 85, 40 €")
    assert retirees == ["30"] and [it.label for it in slide.chart_data] == ["A", "B"] and slide.layout == "takeaway"
    # Courbes comparées : sans la seconde série, il reste une courbe.
    slide, _ = ecarter("dual_line", "20 24 32 28 45")
    assert slide.layout == "sparkline_trend"
    slide, _ = ecarter("stacked_columns", "900 k€, 300 k€, 1,2 M€")
    assert slide.layout == "comparison_table" and slide.table_data.rows[1][2] == "—"


@pytest.mark.parametrize("layout", graphiques.LAYOUTS)
def test_rendu_page_et_memo(layout):
    champs = {k: v for k, v in SLIDES[layout].items()}
    if "chart_data" in champs:
        champs["chart_data"] = [{**champs["chart_data"][0], "explanation": "Parce que"}, *champs["chart_data"][1:]]
    else:
        champs["table_data"] = {**TABLE, "explanations": [["", "Parce que", ""], ["", "", ""]]}
    corps = {"title": "T", "slides": [{"layout": layout, "headline": "H", **champs}]}
    r = client.post("/api/render", json=corps)
    assert r.status_code == 200, r.text
    page = r.text.split('<script id="slideforge-data"')[0]
    assert 'class="gd ' in page and "Données à ajouter" not in page
    assert page.count(' data-explication="Parce que"') == 1
    memo = client.post("/api/render/memo", json=corps)
    assert memo.status_code == 200
    premier = "900 k€" if "table_data" in champs else str(champs["chart_data"][0]["label"])
    assert premier in memo.text

    vide = client.post("/api/render", json={"title": "T", "slides": [{"layout": layout, "headline": "H"}]}).text
    assert "Données à ajouter" in vide and 'class="gd ' not in vide


def test_l_ia_connait_chaque_mise_en_page():
    for layout in backend_main.LAYOUTS_ORDRE:
        assert f"`{layout}` :" in backend_main.PROMPT_SYSTEME_ANTIPPT, layout
        assert layout in backend_main.PROMPT_PLAN_NARRATIF, layout
