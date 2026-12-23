"""Slides de recommandations : format des éléments, contrôles et rendu."""
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

RACINE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE / "backend"))

import main as backend_main  # noqa: E402
import qualite  # noqa: E402
import recommandations  # noqa: E402

client = TestClient(backend_main.app)
ITEMS = {
    "recommendations": ["Regrouper les achats : de meilleurs prix | Priorité 1", "Former les équipes"],
    "key_recommendation": ["Plus simple : un seul outil", "Plus sûre : support inclus"],
    "finding_action": ["Trop de validations → Un seul valideur | Janvier", "Données dispersées → Une base commune"],
}


@pytest.mark.parametrize(
    "texte, attendu",
    [
        ("Agir : parce que | T1", ("Agir", "parce que", "T1")),
        ("Agir", ("Agir", "", "")),
        ("Agir | T1", ("Agir", "", "T1")),
        ("Train: now", ("Train", "now", "")),
        ("Réunion à 10:30", ("Réunion à 10:30", "", "")),
        ("Délai : flou → Calendrier", ("Délai : flou", "Calendrier", "")),
        (" :  | ", ("", "", "")),
    ],
)
def test_decouper(texte, attendu):
    assert recommandations.decouper(texte) == attendu


@pytest.mark.parametrize("layout", recommandations.LAYOUTS)
def test_structure_et_rendu(layout):
    slide = {"layout": layout, "headline": "Titre", "body_items": ITEMS[layout]}
    assert qualite.problemes_structure(slide) == []
    assert qualite.problemes_structure({**slide, "body_items": []}) == [layout]
    assert f"`{layout}` :" in backend_main.PROMPT_SYSTEME_ANTIPPT and layout in backend_main.PROMPT_PLAN_NARRATIF
    r = client.post("/api/render", json={"title": "T", "slides": [slide]})
    assert r.status_code == 200, r.text
    page = r.text.split('<script id="slideforge-data"')[0]
    assert page.count('class="rc-titre"') == 2 and "| " not in page.split('class="rc ')[1].split("</section>")[0]
    memo = client.post("/api/render/memo", json={"title": "T", "slides": [slide]})
    assert memo.status_code == 200 and recommandations.decouper(ITEMS[layout][0])[0] in memo.text


def test_constat_sans_action_signale():
    slide = {"layout": "finding_action", "body_items": ["Constat seul", "Autre → Action"]}
    assert qualite.problemes_structure(slide) == ["finding_action"]


def test_plus_de_mots_permis():
    items = ["Action numéro un : " + "mot " * 15, "Action numéro deux : " + "mot " * 15]
    base = {"headline": "Titre", "body_items": items}
    assert not any("chargée" in a for a in qualite.alertes_slide({**base, "layout": "recommendations"}, None))
    assert any("(20 au plus)" in a for a in qualite.alertes_slide({**base, "layout": "takeaway"}, None))
