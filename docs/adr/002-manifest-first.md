# ADR-002 — Manifest jako jedyne wejście; wizard i CLI to równorzędne edytory

- **Status:** proposed
- **Data:** 2026-12-08

## Kontekst
Wymóg powtarzalności: ten sam wkład ⇒ ten sam wynik. Jeśli wizard trzyma stan po swojemu, a CLI po swojemu, wyniki się rozjadą.

## Decyzja
Wizard niczego nie generuje sam. Wizard to edytor `ecomm.manifest.yaml`, który na koniec woła ten sam `generator-core` co CLI. Decyzje rekomendera (`auto`) są zapisywane do manifestu z `decidedBy`, więc po zapisaniu przestają być obliczeniem.

## Konsekwencje
- Schemat manifestu (Zod) jest też źródłem formularza wizarda (etykiety, opisy, poziom W/Z/O z metadanych schematu).
- Manifest musi być czytelny dla człowieka (YAML, komentarze sekcji przy zapisie z wizarda).
- Test: manifest zapisany przez wizarda i ten sam wpisany ręcznie ⇒ ten sam hash po kanonikalizacji.
