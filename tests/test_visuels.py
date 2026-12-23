"""Visuels ajoutés par l'orateur : sur toute mise en page, gardés partout, jamais envoyés à l'IA."""
import json
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

RACINE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE / "backend"))

import main as backend_main  # noqa: E402

client = TestClient(backend_main.app)

IMAGE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
CONTENU = {
    "headline": "Une idée",
    "body_items": ["A : x", "B : y", "C : z"],
    "stat": "42 %",
    "target_percent": 42,
    "chart_data": [{"label": "A", "value": 1, "display_value": "1"}, {"label": "B", "value": 2, "display_value": "2"}],
    "table_data": {"columns": ["Critère", "X", "Y"], "rows": [["Prix", "1", "2"]]},
}


def _rendre(slide, route="/api/render"):
    reponse = client.post(route, json={"title": "T", "slides": [slide]})
    assert reponse.status_code == 200, reponse.text
    return reponse.text


@pytest.mark.parametrize("layout", sorted(backend_main.LAYOUTS_VALIDES))
def test_un_visuel_s_affiche_sur_chaque_mise_en_page(layout):
    html = _rendre({**CONTENU, "layout": layout, "visuals": [{"src": IMAGE, "alt": "Photo du site", "w": 30}]})
    assert f'<img src="{IMAGE}" alt="Photo du site" />' in html
    assert "visuel-droite" in html.split('data-index="0"')[0].rsplit("<section", 1)[1]
    assert "--reserve-droite: 440.0px" in html


def test_place_libre_et_gauche():
    visuels = [
        {"src": IMAGE, "place": "free", "x": 12.5, "y": 20, "w": 25},
        {"kind": "diagram", "code": "flowchart LR\n A --> B", "place": "left", "w": 40},
    ]
    html = _rendre({**CONTENU, "layout": "quote", "visuals": visuels})
    assert "left: 12.5%; top: 20.0%; width: 25.0%;" in html
    assert 'data-mermaid-idx="0" data-visuel-idx="1"' in html
    assert "--reserve-gauche: 568.0px" in html
    assert "--reserve-droite: " not in html.split("</head>")[1].split("<script")[0]


def test_sans_visuel_la_slide_ne_change_pas():
    corps = _rendre({**CONTENU, "layout": "quote"}).split("</head>")[1].split("<script")[0]
    assert "visuel" not in corps.replace("visuels-colonne", "visuel").replace("Zoomer un visuel", "")


def test_visuels_illisibles_ecartes_et_valeurs_bornees():
    slide = backend_main.Slide.model_validate(
        {
            "layout": "quote",
            "headline": "x",
            "visuals": [
                {"src": "https://exemple.fr/suivi.png"},
                {"kind": "diagram", "code": ""},
                "texte",
                {"kind": "video", "src": IMAGE},
                {"src": IMAGE, "x": "abc", "y": -4, "w": 900, "alt": None},
            ],
        }
    )
    assert [(v.x, v.y, v.w, v.alt) for v in slide.visuals] == [(0.0, 0.0, 100.0, "")]
    trop = {"layout": "quote", "headline": "x", "visuals": [{"src": IMAGE}] * 9}
    assert len(backend_main.Slide.model_validate(trop).visuals) == backend_main.VISUELS_MAX


def test_description_echappee():
    html = _rendre({**CONTENU, "layout": "quote", "visuals": [{"src": IMAGE, "alt": '"><script>alert(1)</script>'}]})
    assert "<script>alert(1)" not in html


def test_memo_montre_le_visuel():
    assert IMAGE in _rendre({**CONTENU, "layout": "quote", "visuals": [{"src": IMAGE}]}, "/api/render/memo")


def test_reformulation_garde_les_visuels_sans_les_envoyer(monkeypatch):
    messages = []

    def faux(prompt, message, **_):
        messages.append(message)
        return "", {"layout": "quote", "headline": "Autre"}

    monkeypatch.setattr(backend_main, "_appeler_ia_json", faux)
    slide = {**CONTENU, "layout": "takeaway", "visuals": [{"id": "v1", "src": IMAGE}]}
    reponse = client.post("/api/slide/rewrite", json={"slide": slide, "instruction": "Plus court"})
    assert reponse.status_code == 200, reponse.text
    assert [v["id"] for v in reponse.json()["visuals"]] == ["v1"]
    assert "base64" not in messages[0] and '"visuals"' not in messages[0]


def test_historique_garde_les_visuels(monkeypatch, tmp_path):
    monkeypatch.setenv("SLIDEFORGE_DATA_DIR", str(tmp_path))
    slide = {**CONTENU, "layout": "quote", "visuals": [{"id": "v1", "src": IMAGE, "place": "free", "x": 10}]}
    cree = client.post("/api/history", json={"title": "T", "slides": [slide]}).json()
    relu = client.get(f"/api/history/{cree['id']}").json()
    assert relu["slides"][0]["visuals"][0]["x"] == 10
    assert json.loads(json.dumps(relu))["slides"][0]["visuals"][0]["src"] == IMAGE
