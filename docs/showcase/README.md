# Showcase Shopify (US) — przegląd

Trzy publiczne sklepy pokazowe na Shopify, wygenerowane przez fabrykę, przygotowane na rekrutację. Rynek US, a elektronika dodatkowo UE.

| Dokument | Co zawiera |
|---|---|
| [PRD-012](../prd/PRD-012-shopify-showcase.md) | zakres, wymagania, kryteria akceptacji, otwarte decyzje |
| [PRD-013](../prd/PRD-013-recommendations.md) | rekomendacje („Customers also bought” i inne) |
| [PRD-014](../prd/PRD-014-compliance-us-eu.md) | zgodność z przepisami US/UE jako dane |
| [PRD-015](../prd/PRD-015-accessibility.md) | dostępność WCAG 2.2 AA, ADA, EAA |
| [ADR-009](../adr/009-public-showcase-repos.md) – [ADR-012](../adr/012-accessibility-baseline.md) | decyzje: publiczne repa, compliance, rekomendacje, dostępność |
| [ADR-014](../adr/014-saleor-live-store-own-server.md) | **sklep na żywo:** Voltaic Supply na Saleor + Stripe, aplikacja płatności w Pythonie, własny serwer (Docker Compose + Caddy). Repo: `voltaic-live`, `saleor-stripe-payments` |
| [ADR-013](../adr/013-live-store-medusa-stripe-aws.md), [PRD-016](../prd/PRD-016-live-store-medusa-aws.md) | *zastąpione przez ADR-014* — wcześniejszy wariant Medusa + AWS |
| [shop-briefs.md](shop-briefs.md) | trzy sklepy: pozycjonowanie, persony, funkcje, momenty „wow” |
| [presentation.md](presentation.md) | **deck** (Markdown, zgodny z Marp → PDF/PPTX), 15 slajdów, notatki prelegenta |
| [presentation-storyline.md](presentation-storyline.md) | 14 slajdów, demo na żywo, pytania i odpowiedzi |
| [compliance-us-eu.md](../reference/compliance-us-eu.md) | katalog przepisów ze źródłami i statusem weryfikacji |

## Kolejność realizacji
| Krok | Wynik | Zależy od |
|---|---|---|
| 1 | Adapter Shopify (PRD-009): klient Storefront API, import Admin API, kontrakt | — |
| 2 | Rynek US w rejestrze: moduły `payment.shopify-payments`, `tax.shopify-tax`, profile `registry/compliance/{us,eu}` | 1 |
| 3 | Komponenty zgodności + `compliance-check` (PRD-014) | 2 |
| 4 | Rekomendacje (PRD-013) | 1 |
| 5 | Bramka dostępności w CI (PRD-015) | — (równolegle) |
| 6 | 3 manifesty showcase + snapshoty + zdjęcia produktów | 2 |
| 7 | 3 dev store'y (ręcznie) + import + seed zamówień testowych + spike checkoutu (O-4) | 1, 6 |
| 8 | Demo + CI (Lighthouse, axe, e2e, verify, gitleaks) + README | 3–7 |
| 9 | Publikacja publicznych repo (każde po potwierdzeniu) | 8 |
| 10 | Deck i nagrania demo | 8 |

## Decyzje do podjęcia przez Ciebie
Patrz PRD-012, sekcja „Otwarte” (O-1…O-7), PRD-013 (próg prywatności) i PRD-015 (audyt zewnętrzny).
