# 06 — Słownik

| Pojęcie | Znaczenie |
|---|---|
| **Fabryka** | to repo (`ecommgenerator`): wizard, CLI, generator, rejestr |
| **Manifest** | `ecomm.manifest.yaml` — kompletny, kanoniczny wkład dla jednego sklepu |
| **Kanonikalizacja** | doprowadzenie manifestu do jednej postaci (sortowanie, normalizacja, domyślne wartości), żeby różne zapisy tego samego dawały ten sam hash |
| **Lock** | `ecomm.lock.json` — wersje generatora i rejestru + hashe wejścia i wyjścia |
| **Rejestr** | katalog `registry/`: platformy, szablony, moduły, reguły — dane, nie kod |
| **Moduł** | funkcja sklepu (np. `payment.przelewy24`) z implementacją per platforma |
| **Szablon** | rodzina komponentów React storefrontu (v1: `atelier`), niezależna od platformy (ADR-006) |
| **Preset** | wariant szablonu dla branży: tokeny domyślne + kompozycja strony głównej + warianty nagłówka/karty produktu |
| **CommerceClient** | wspólny interfejs storefrontu do backendu; implementacja per platforma |
| **Capabilities** | flagi funkcji, które dana platforma wspiera; UI ukrywa resztę |
| **Instalator** | `ecomm` CLI + wizard: z manifestu stawia boilerplate sklepu dostosowany do klienta |
| **Boilerplate** | starter backendu platformy + storefront z szablonem — punkt wyjścia, który instalator parametryzuje |
| **Starter** | pliki Eta w `starters/<platform>/`, z których powstaje repo sklepu |
| **Adapter** | pakiet, który dla danej platformy tłumaczy manifest na plan plików i kroki provisioningu |
| **Pipeline** | validate → canonicalize → recommend → resolve → plan → render → write → lock |
| **Efekt uboczny** | wszystko poza pipeline'em: git, GitHub, Docker, import danych, task-manager |
| **Enrichment** | opcjonalny krok z LLM, którego wynik zapisujemy i traktujemy jako wejście |
| **Taskplan** | `taskplan.json` — anchor, epiki i zadania (EN) dla task-managera |
| **Pilot** | pierwszy realny sklep przepuszczony przez generator; jego manifest jest golden fixture'em |
| **Seed file** | plik generowany raz, potem własność zespołu (`owner: user` w locku) |
