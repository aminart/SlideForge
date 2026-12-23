"""Explication d'un chiffre : enregistrée avec la slide, ouverte au clic dans la page, jamais confiée à l'IA."""
import json
import sys
from pathlib import Path

from fastapi.testclient import TestClient

RACINE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE / "backend"))

import main as backend_main  # noqa: E402

client = TestClient(backend_main.app)

DONNEES = [
    {"label": "Nord", "value": 150, "display_value": "150 k€", "explanation": "Deux contrats\nsignés en mars"},
    {"label": "Sud", "value": 80, "display_value": "80 k€"},
]
TABLEAU = {
    "columns": ["Critère", "Offre A", "Offre B"],
    "rows": [["Coût", "12 k€", "18 k€"], ["", "", ""], ["Délai", "3 mois", "6 mois"]],
    "explanations": [["", "Remise de volume", ""], ["", "", ""], ["", "", "Recrutement compris"]],
}


def _slide(**champs):
    return backend_main.Slide.model_validate({"layout": "column_chart", "headline": "Le Nord accélère", **champs})


def _rendre(**champs):
    r = client.post("/api/render", json={"title": "T", "slides": [{"headline": "H", **champs}]})
    assert r.status_code == 200, r.text
    return r.text.split('<script id="slideforge-data"')[0]


def test_explications_du_tableau_suivent_leurs_lignes():
    table = _slide(layout="comparison_table", table_data=TABLEAU).table_data
    assert [ligne[0] for ligne in table.rows] == ["Coût", "Délai"]
    assert table.explanations == [["", "Remise de volume", ""], ["", "", "Recrutement compris"]]
    # Trop courtes, invalides ou vides : jamais décalées par rapport aux cellules.
    base = {**TABLEAU, "rows": [["Coût", "1", "2"], ["Délai", "3", "4"]]}
    courte = backend_main.TableData.model_validate({**base, "explanations": [None, ["", "a"]]})
    assert courte.explanations == [["", "", ""], ["", "a", ""]]
    assert backend_main.TableData.model_validate({**base, "explanations": [["", ""]]}).explanations == []


def test_chaque_graphique_ouvre_ses_explications():
    for layout in ("scale_bars", "sparkline_trend", "column_chart", "versus", "stacked_share"):
        html = _rendre(layout=layout, chart_data=DONNEES)
        assert html.count(' data-explication="Deux contrats\nsignés en mars"') == 1, layout
        assert ' data-explication-libelle="Nord" data-explication-valeur="150 k€"' in html, layout
    for layout in ("big_stat", "donut_metric"):
        html = _rendre(layout=layout, stat="78 %", target_percent=78, stat_explanation="Sur 200 réponses")
        assert html.count(' data-explication="Sur 200 réponses"') == 1, layout
    html = _rendre(layout="comparison_table", table_data=TABLEAU)
    assert ' data-explication="Recrutement compris" data-explication-libelle="Délai · Offre B"' in html
    assert ' data-explication="Remise de volume" data-explication-libelle="Coût · Offre A"' in html


def test_sans_explication_rien_de_cliquable_et_texte_echappe():
    assert ' data-explication="' not in _rendre(layout="column_chart", chart_data=[DONNEES[1], DONNEES[1]])
    piege = '"><img src=x onerror=alert(1)>'
    html = _rendre(layout="versus", chart_data=[{**DONNEES[0], "explanation": piege}, DONNEES[1]])
    assert "<img src=x" not in html


def test_reformulation_garde_les_explications_sans_les_envoyer(monkeypatch):
    recus = []

    def faux_ia(_systeme, message, **_):
        recus.append(message)
        # Ordre inversé, un libellé reformulé, et l'IA tente d'écrire une explication.
        reponse = {
            "layout": "column_chart",
            "headline": "Nouveau titre",
            "chart_data": [
                {"label": "Sud", "value": 80, "explanation": "inventée"},
                {"label": "Région Nord", "value": 150},
            ],
            "table_data": {"columns": ["Critère", "Offre B", "Offre A"], "rows": [["Délai", "6 mois", "3 mois"], ["Coût", "18 k€", "12 k€"]]},
        }
        return None, reponse

    monkeypatch.setattr(backend_main, "_appeler_ia_json", faux_ia)
    slide = _slide(chart_data=DONNEES, table_data=TABLEAU, stat_explanation="Sur 200 réponses")
    r = client.post("/api/slide/rewrite", json={"slide": json.loads(slide.model_dump_json()), "instruction": "Plus court"})
    assert r.status_code == 200, r.text
    nouvelle = r.json()
    assert "explanation" not in recus[0] and "Deux contrats" not in recus[0]
    assert [it["explanation"] for it in nouvelle["chart_data"]] == ["", "Deux contrats\nsignés en mars"]
    assert nouvelle["table_data"]["explanations"] == [["", "Recrutement compris", ""], ["", "", "Remise de volume"]]
    assert nouvelle["stat_explanation"] == "Sur 200 réponses"
