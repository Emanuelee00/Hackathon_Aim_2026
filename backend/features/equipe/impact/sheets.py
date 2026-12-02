"""The impact tables of each structure: the sheets of « Mesures d'impact_Tableau préparatoire.xlsx », their columns
and the values already written in that file. One source for the site, the Excel import and the Excel export.
"""

from typing import Any


def col(key: str, label: str, kind: str = "text", width: int = 200, **extra) -> dict:
    return {"key": key, "label": label, "kind": kind, "width": width, **extra}


WEEK = col("week", "Semaine du", "date", 160)
VISITORS = [
    "Associations (ex : CHSL)",
    "SISTA",
    "Coworking",
    "Voisinage",
    "Partenaires institutionnels",
    "Entreprises / séminaires",
    "Curiosité / visite spontanée",
]
COLLECTION = [
    "Carnet à l’accueil (inscription libre)",
    "Tableau rapide rempli par l’équipe",
    "Formulaire numérique simple (QR code)",
]
ATTENDANCE = [
    "Nombre de participants",
    "Public concerné (dames, enfants, partenaires, public extérieur…)",
]
PLACE_IMPACT = [
    "Nouvelle arrivée hébergement ? (oui/non + nombre)",
    "Projet lancé ou en cours ?",
    "Partenaires présents ?",
]
PROPOSALS = [
    "On le mesure déjà",
    "On ne le fait pas encore mais on pourrait",
    "On ne le fait pas car pas pertinent",
]


def number(key: str, label: str) -> dict:
    return col(key, label, "number", 150)


def text(key: str, label: str, width: int = 240) -> dict:
    return col(key, label, "text", width)


# The "Indicateurs" sheet had one figure per indicator: here one row per week, so the weeks add up and compare.
INDICATORS = [
    WEEK,
    number("people", "Personnes accueillies (total)"),
    number("coworking", "Nouveaux inscrits coworking"),
    number("events", "Événements organisés"),
    number("seminars", "Séminaires réalisés"),
    number("walkins", "Passages spontanés"),
    text("notes", "Notes"),
]

# The "Questionnaire" sheet, one row per week: its questions in the file's order, the section first in each heading.
QUESTIONNAIRE = [
    WEEK,
    number("cantineOpenings", "Petites Cantines · Ouvertures cette semaine"),
    number("cantinePeople", "Petites Cantines · Personnes accueillies"),
    number("cantineAverage", "Petites Cantines · Moyenne par ouverture"),
    number("cantineNew", "Petites Cantines · Nouveaux participants"),
    text("cantineMoments", "Petites Cantines · Moments marquants / retours"),
    number("coworkNew", "Coworking · Nouvelles inscriptions"),
    number("coworkActive", "Coworking · Utilisateurs actifs cette semaine"),
    text("coworkRate", "Coworking · Taux d’occupation estimé", 170),
    number("coworkVisits", "Coworking · Visites / demandes d’information"),
    text("coworkNotes", "Coworking · Retours ou observations"),
    number("seminarBookings", "Séminaires · Réservations reçues"),
    number("seminarsDone", "Séminaires · Réalisés cette semaine"),
    text(
        "seminarDetail",
        "Séminaires · Pour chaque séminaire : organisation, date, participants",
        300,
    ),
    text("seminarHow", "Séminaires · Comment cela s’est-il passé ?"),
    text("seminarGood", "Séminaires · Points positifs"),
    text("seminarImprove", "Séminaires · Points d’amélioration"),
    number("neighbours", "Voisinage · Voisins passés (estimation)"),
    text("neighboursNature", "Voisinage · Nature des échanges / visites"),
    text("neighboursLinks", "Voisinage · Nouvelles connexions ou opportunités"),
    number("chapelEvents", "Chapelle · Événements organisés"),
    text("chapelDetail", "Chapelle · Détail : type, date, fréquentation", 280),
    text("chapelMood", "Chapelle · Ambiance / retours"),
    number("concerts", "Culture · Concerts"),
    number("evenings", "Culture · Soirées"),
    number("workshops", "Culture · Ateliers / rencontres"),
    text("cultureMoments", "Culture · Moments marquants"),
    text("story", "Récit libre de la semaine", 320),
    text("works", "Ce qui fonctionne bien"),
    text("toImprove", "Ce qui est à améliorer"),
    text("needs", "Besoins ou décisions à prendre"),
    text("priorities", "Priorités pour la semaine prochaine"),
    text("catchupForgotten", "Rattrapage · Événements ou activités oubliés"),
    text("catchupApprox", "Rattrapage · Données approximatives"),
    text("visitorsProfile", "Passages · Profil dominant des visiteurs"),
    text("visitorsTrend", "Passages · Évolution observée (plus / moins / différent)"),
    text("visitorsPeaks", "Passages · Périodes d’affluence remarquées"),
    text("denseDays", "Intensité · Journées marquantes", 320),
]

# « À noter pour chaque passage significatif » asks for one line per visit, so it is a table of its own.
VISITS = [
    col("date", "Date", "date", 160),
    col("visitor", "Type de visiteur", "choice", 210, options=VISITORS),
    text("why", "Pourquoi la personne est venue"),
    text("how", "Comment elle a connu le lieu"),
    text("next", "Suite envisagée / opportunité"),
    col("collection", "Mode de collecte", "choice", 220, options=COLLECTION),
]

# "Menu listes": for each kind of activity, what is measured and whether it is measured already.
LISTS = [
    text("activity", "Type d’activité", 200),
    col("attendance", "Fréquentation", "choice", 260, options=ATTENDANCE),
    col("placeImpact", "Impact lieu", "choice", 280, options=PLACE_IMPACT),
    text("notes", "Notes libres", 200),
    col("proposal", "Proposition", "choice", 260, options=PROPOSALS),
    text("details", "Où ? Pourquoi ?", 180),
]

SHEETS: list[dict[str, Any]] = [
    {
        "id": "indicators",
        "title": "Indicateurs",
        "item": "semaine",
        "columns": INDICATORS,
    },
    {
        "id": "questionnaire",
        "title": "Questionnaire",
        "item": "semaine",
        "columns": QUESTIONNAIRE,
    },
    {"id": "visits", "title": "Passages", "item": "passage", "columns": VISITS},
    {"id": "lists", "title": "Menu listes", "item": "activité", "columns": LISTS},
]
BY_ID = {sheet["id"]: sheet for sheet in SHEETS}

# The values already written in the file. "Menu listes" is the same for everyone at the start; the dense day
# described in the questionnaire is Chez Marthe's own.
LISTS_SEED = [
    {
        "activity": "Comité opérationnel",
        "attendance": ATTENDANCE[0],
        "placeImpact": PLACE_IMPACT[0],
        "proposal": PROPOSALS[0],
        "details": "Où ? tableau, carnet",
    },
    {
        "activity": "Formation",
        "attendance": ATTENDANCE[1],
        "placeImpact": PLACE_IMPACT[1],
        "proposal": PROPOSALS[1],
    },
    {
        "activity": "Atelier",
        "placeImpact": PLACE_IMPACT[2],
        "proposal": PROPOSALS[2],
        "details": "Pourquoi ?",
    },
    *(
        {"activity": name}
        for name in (
            "Déjeuner / cantine",
            "Hébergement",
            "Réunion",
            "Concert",
            "Location de salle",
            "Chantier participatif",
            "Presse / visite officielle",
            "Coworking",
            "Autre",
        )
    ),
]
DENSE_DAY = (
    "Aujourd’hui : atelier collage, cours de yoga, arrivée d’un séminaire (présent sur deux jours), "
    "présence des Sistas en coworking, premier déjeuner des coworkers, visite du directeur de l’école voisine, "
    "réunion technique avec l’équipe opérationnelle (HAS, Batigere, EPS)."
)


def seed(structure_id: str, sheet_id: str) -> list[dict]:
    """What a structure finds before it saves anything."""
    if sheet_id == "lists":
        rows = LISTS_SEED
    elif sheet_id == "questionnaire" and structure_id == "chez-marthe":
        rows = [{"denseDays": DENSE_DAY}]
    else:
        rows = []
    return [{"id": f"{sheet_id}-{index}", **row} for index, row in enumerate(rows, 1)]
