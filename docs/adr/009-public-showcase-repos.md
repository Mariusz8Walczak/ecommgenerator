# ADR-009 — Publiczne repozytoria pokazowe (showcase) dla Shopify, rynek US

- **Status:** proposed
- **Data:** 2026-12-09

## Kontekst
ADR-001 i PRD-007 trzymają repozytoria sklepów lokalnie, a GitHub zostawiają na później. Potrzebujemy trzech **publicznych** repozytoriów storefrontów na Shopify. Mają one pokazać możliwości fabryki podczas rekrutacji, czyli przed osobą techniczną, która przeczyta kod, a nie tylko obejrzy zrzuty ekranu. Odbiorcą sklepów jest rynek amerykański. Elektronika ma dodatkowo pokazać zgodność z normami UE.

Ryzyko: repo, które nie powstało z fabryki, nic o fabryce nie dowodzi. Do tego każde ręczne „podrasowanie” rozjeżdża się z generatorem.

## Decyzja
Trzy repozytoria pokazowe to zwykłe repa `shop-<slug>` **wygenerowane z manifestów** (`fixtures/manifests/showcase-*.yaml`) przez adapter Shopify (PRD-009). Wyjątek od ADR-001 obejmuje tylko te trzy repa. Publikujemy je jako publiczne z licencją MIT, a CI w każdym repo uruchamia `ecomm verify` i pokazuje wynik jako badge. Ręczne zmiany są dozwolone wyłącznie w plikach `owner: user` (`overrides/`, `content/`, `home.json`). Każde repo działa w dwóch trybach: **mock** (domyślnie, bez sklepu i bez tokenów) oraz **live** (dev store Shopify po ustawieniu `.env`). Zakres i wymagania opisuje PRD-012.

## Rozważane opcje
| Opcja | Za | Przeciw |
|---|---|---|
| A. Repa generowane z manifestów + `verify` w CI (wybrana) | dowód działania fabryki; powtarzalność; każda poprawka trafia do generatora i działa we wszystkich sklepach | najpierw trzeba zbudować adapter Shopify (faza 8) |
| B. Ręcznie dopieszczone repa na bazie startera | szybciej do pierwszego efektu | nie dowodzi niczego o fabryce; dryf względem generatora |
| C. Jedno monorepo z trzema sklepami | jedno miejsce, jeden CI | nie wygląda jak prawdziwy sklep klienta; zaciera model „repo per sklep” (ADR-001) |

## Konsekwencje
- Kolejność prac: adapter Shopify (PRD-009), potem moduły rynku US i compliance (PRD-014), rekomendacje (PRD-013), dostępność (PRD-015), na końcu publikacja.
- `ecomm publish --github` (FR-007-03) trzeba włączyć dla tych trzech repo. Każde utworzenie publicznego repo wymaga osobnego potwierdzenia użytkownika.
- Do rozstrzygnięcia (PRD-012, Otwarte): czy upubliczniamy zvendorowany `shop-workspace` (ADR-008), czyli część kodu fabryki.
- Sekrety: w repo jest tylko `.env.example`. Skan sekretów (gitleaks) w CI blokuje merge.
- Rynek US wymaga nowych modułów rejestru (płatności i podatki Shopify, przepisy US). Moduły PL zostają bez zmian.
