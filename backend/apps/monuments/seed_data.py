"""Seed data for the five demonstration monuments.

HONESTY NOTE: when this file was written the development environment could not
reach Wikipedia, UNESCO or Wikimedia Commons (network blocked), so no page was
fetched. Only basic, widely documented facts are included, and every source is
stored with `retrieved_at = None` and a note saying it must be checked. No
images are seeded because their licences could not be verified. Everything is
flagged as demonstration data until an administrator verifies it.

Facts deliberately left out (uncertain without a fetched source): construction
dates, dynasties, coordinates, Raigad's UNESCO status.
"""

UNVERIFIED_NOTE = "Listed as a reference but not fetched by the seed command. An administrator must open and check this source."

MONUMENTS = [
    {
        "name": "Ajanta Caves",
        "category": "cave",
        "state": "Maharashtra",
        "district": "Chhatrapati Sambhajinagar (Aurangabad)",
        "unesco_year": 1983,
        "summary": "Buddhist rock-cut cave monuments in Maharashtra, inscribed on the UNESCO World Heritage List.",
        "sources": [
            ("unesco", "Ajanta Caves — UNESCO World Heritage Centre", "https://whc.unesco.org/en/list/242"),
            ("wikipedia", "Ajanta Caves — Wikipedia", "https://en.wikipedia.org/wiki/Ajanta_Caves"),
        ],
    },
    {
        "name": "Ellora Caves",
        "category": "cave",
        "state": "Maharashtra",
        "district": "Chhatrapati Sambhajinagar (Aurangabad)",
        "unesco_year": 1983,
        "summary": "Rock-cut cave complex in Maharashtra with Buddhist, Hindu and Jain monuments, inscribed on the UNESCO World Heritage List.",
        "sources": [
            ("unesco", "Ellora Caves — UNESCO World Heritage Centre", "https://whc.unesco.org/en/list/243"),
            ("wikipedia", "Ellora Caves — Wikipedia", "https://en.wikipedia.org/wiki/Ellora_Caves"),
        ],
    },
    {
        "name": "Konark Sun Temple",
        "category": "temple",
        "state": "Odisha",
        "district": "Puri",
        "unesco_year": 1984,
        "summary": "Temple dedicated to the Sun god Surya at Konark, Odisha, inscribed on the UNESCO World Heritage List.",
        "sources": [
            ("unesco", "Sun Temple, Konârak — UNESCO World Heritage Centre", "https://whc.unesco.org/en/list/246"),
            ("wikipedia", "Konark Sun Temple — Wikipedia", "https://en.wikipedia.org/wiki/Konark_Sun_Temple"),
        ],
    },
    {
        "name": "Shaniwar Wada",
        "category": "palace",
        "state": "Maharashtra",
        "district": "Pune",
        "unesco_year": None,
        "summary": "Historic fortified palace complex in Pune, Maharashtra, associated with the Peshwas of the Maratha Empire.",
        "sources": [
            ("wikipedia", "Shaniwar Wada — Wikipedia", "https://en.wikipedia.org/wiki/Shaniwar_Wada"),
        ],
    },
    {
        "name": "Raigad Fort",
        "category": "fort",
        "state": "Maharashtra",
        "district": "Raigad",
        "unesco_year": None,
        "summary": "Hill fort in Maharashtra associated with Chhatrapati Shivaji Maharaj and the Maratha Empire.",
        "sources": [
            ("wikipedia", "Raigad Fort — Wikipedia", "https://en.wikipedia.org/wiki/Raigad_Fort"),
            ("unesco", "Maratha Military Landscapes of India — UNESCO (check whether Raigad is a component)", "https://whc.unesco.org/en/list/1739"),
        ],
    },
]
