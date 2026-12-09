> **Nieaktualne (2026-12-09):** zastąpione przez ADR-014 (Saleor + Python, własny serwer). Aktualny zakres: projekty `saleor-stripe-payments` i `voltaic-live` w task-managerze. Wymagania dotyczące webhooków, idempotencji i sporów (FR-016-10…17) przeszły do tych projektów.

# PRD-016 — Sklep na żywo: Voltaic Supply na Medusa + Stripe + AWS, usługa `dispute-sentinel`

## Cel
Działający sklep pod publicznym adresem, z prawdziwymi (testowymi) płatnościami Stripe, webhookami i obsługą sporów. Ma pokazać pełną własność systemu: storefront React, backend Medusa, infrastrukturę AWS w IaC i usługę w Pythonie, która chroni sprzedawcę przed chargebackami. Decyzja: ADR-013.

## Użytkownicy
| Kto | Co ma zobaczyć |
|---|---|
| Rekruter / inżynier oceniający | adres sklepu, zakup kartą testową, a potem spór widoczny w panelu z historią zdarzeń |
| Kupujący (demo) | normalny sklep z elektroniką, przejrzyste dane transakcji po zakupie |
| Operator sklepu (demo) | panel Medusy z widżetem sporów, alerty, automatyczne zwroty według reguł |

## Zakres
```
            CloudFront ──► S3 (obrazy)
               │
 kupujący ──► ALB ──► ECS Fargate: storefront (React Router SSR)
                         │ Store API
                         ▼
                    ECS Fargate: Medusa server + worker ──► RDS Postgres, ElastiCache Redis
                         ▲ Admin API (status sporu)
                         │
 Stripe ──webhook──► API Gateway ──► SQS (+DLQ) ──► Lambda (Python): dispute-sentinel ──► DynamoDB (idempotencja, log zdarzeń)
                                                                     └─► SNS/e-mail: alert
```

| Element | Technologia | Repo / katalog |
|---|---|---|
| Storefront | `atelier/circuit-spec`, klient `commerce-clients/medusa` | `storefront/` |
| Backend | Medusa v2.23.2 + `@medusajs/payment-stripe` | `backend/` |
| Usługa sporów | Python 3.13, AWS Lambda, Powertools for AWS Lambda (logi, metryki, idempotencja) | `services/dispute-sentinel/` |
| Widżet admina | React (Medusa admin extension) na stronie zamówienia | `backend/src/admin/widgets/` |
| Infrastruktura | AWS CDK (Python) | `infra/` |
| CI/CD | GitHub Actions + OIDC do AWS (bez długożyjących kluczy) | `.github/workflows/` |

## Wymagania funkcjonalne

### Sklep
| Id | Wymaganie |
|---|---|
| FR-016-01 | Sklep powstaje z manifestu `fixtures/manifests/showcase-electronics-medusa.yaml` (różnica względem wersji Shopify tylko w `platform.choice` i modułach płatności). `ecomm verify` = 0. |
| FR-016-02 | Region US (USD) na start, region EU (EUR) w drugim kroku. Profile zgodności według PRD-014. |
| FR-016-03 | Płatność kartą przez Stripe Payment Element w trybie testowym, 3-D Secure obsłużone. Zamówienie powstaje dopiero po potwierdzeniu płatności (webhook `payment_intent.succeeded`), nie po przekierowaniu. |
| FR-016-04 | **Przejrzyste dane transakcji:** `statement_descriptor_suffix` z numerem zamówienia. Na stronie podziękowania i w e-mailu: „How this charge appears on your statement” + kontakt. Cel: mniej sporów „nie rozpoznaję transakcji”. |
| FR-016-05 | Baner „Demo store — Stripe test mode, no real charges” na każdej stronie. W panelu działają tylko karty testowe. |

### `dispute-sentinel` (Python)
| Id | Wymaganie |
|---|---|
| FR-016-10 | Endpoint webhooka weryfikuje podpis Stripe (`Stripe-Signature`, tolerancja czasu) przed wrzuceniem do SQS. Zły podpis daje 400 i metrykę `webhook.signature_invalid`. |
| FR-016-11 | Obsługiwane zdarzenia: `charge.dispute.created`, `charge.dispute.updated`, `charge.dispute.closed`, `radar.early_fraud_warning.created`, `charge.refunded`. Pozostałe są potwierdzane i ignorowane z metryką. |
| FR-016-12 | Idempotencja po `event.id` (DynamoDB, TTL 30 dni). Ponowne dostarczenie i zdarzenia w złej kolejności nie zmieniają wyniku. Stan sporu jest automatem stanów, a przejścia wsteczne są odrzucane z logiem. |
| FR-016-13 | Reguła automatycznego zwrotu: `early_fraud_warning` dla zamówienia **niewysłanego** → pełny zwrot przez Stripe z kluczem idempotencji i anulowanie zamówienia w Medusie. Zamówienie wysłane → alert do operatora, bez automatu. Reguły w `config/dispute-rules.yaml`. |
| FR-016-14 | Każde zdarzenie aktualizuje metadane zamówienia w Medusie (`dispute.status`, `dispute.reason`, `dispute.amount`, `dispute.evidence_due_by`) przez Admin API. |
| FR-016-15 | Alert (SNS → e-mail) przy nowym sporze z terminem dostarczenia dowodów. Przypomnienie 72 h przed terminem (EventBridge Scheduler). |
| FR-016-16 | Pakiet dowodów: dla sporu generowany jest szkic odpowiedzi (dane zamówienia, adres i numer przesyłki, log dostawy, zgoda na regulamin z datą, IP klienta) zapisany w S3. Wysyłka do Stripe dopiero po akceptacji w panelu. |
| FR-016-17 | Kolejka DLQ po 5 nieudanych próbach. Alarm CloudWatch przy DLQ > 0. Skrypt `replay-dlq` ponownie przetwarza zdarzenia. |

### Panel (React)
| Id | Wymaganie |
|---|---|
| FR-016-20 | Widżet na stronie zamówienia w adminie Medusy: status sporu, oś czasu zdarzeń, termin dowodów, przyciski „Accept dispute” / „Submit evidence” (z potwierdzeniem). |
| FR-016-21 | Widok listy: zamówienia ze sporem lub ostrzeżeniem, filtr po statusie i terminie. |

### Infrastruktura i operacje
| Id | Wymaganie |
|---|---|
| FR-016-30 | Całość w AWS CDK (Python): `cdk deploy` stawia środowisko, a `cdk destroy` usuwa je bez ręcznych kroków (poza snapshotem RDS, opcjonalnym). |
| FR-016-31 | Sekrety (klucze Stripe, sekret webhooka, hasło DB, klucz Admin API Medusy) wyłącznie w Secrets Manager. Zadania ECS i Lambda czytają je przez IAM z minimalnymi uprawnieniami. |
| FR-016-32 | CI/CD: GitHub Actions z OIDC do AWS. Deploy po zielonych testach. Migracje Medusy jako osobne zadanie ECS przed przełączeniem ruchu. |
| FR-016-33 | Obserwowalność: logi strukturalne JSON z `correlation_id` (zamówienie / payment intent / event), metryki (webhooki przyjęte, odrzucone, zduplikowane, czas przetwarzania, spory per status), dashboard CloudWatch, alarmy: DLQ, 5xx storefrontu/backendu, błędy Lambdy. |
| FR-016-34 | Alarm budżetowy AWS (domyślnie 50 USD/mies.) i wyłączanie środowiska poza godzinami demo (opcjonalny harmonogram skalowania ECS do 0). |

## Wymagania niefunkcjonalne
| Id | Wymaganie |
|---|---|
| NFR-016-01 | Webhook: odpowiedź 2xx < 300 ms p95 (tylko weryfikacja + SQS). Przetwarzanie < 10 s p95. |
| NFR-016-02 | Testy usługi: pytest z pokryciem ≥ 90% logiki (automat stanów, reguły, idempotencja), testy kontraktowe na zapisanych payloadach Stripe, test integracyjny z `stripe trigger` / Stripe CLI w CI. |
| NFR-016-03 | Scenariusze brzegowe z testami: duplikat zdarzenia, zła kolejność (`updated` przed `created`), spór dla nieistniejącego zamówienia, zwrot częściowy, spór po zwrocie, timeout Admin API Medusy (retry z backoffem), zły podpis. |
| NFR-016-04 | Storefront spełnia NFR-012-01 (Lighthouse) i PRD-015 (WCAG 2.2 AA) także na Medusie. |
| NFR-016-05 | Typowanie: mypy `--strict` dla usługi, TypeScript strict dla reszty. Lint: ruff. |

## Kryteria akceptacji
- Na publicznym adresie: zakup kartą testową Stripe → zamówienie w panelu Medusy.
- Karta testowa wywołująca spór → w ciągu 10 s widżet zamówienia pokazuje spór z terminem dowodów, a e-mail z alertem dochodzi.
- Karta testowa wywołująca early fraud warning na niewysłanym zamówieniu → automatyczny zwrot i anulowanie, widoczne na osi czasu.
- Ponowne wysłanie tego samego zdarzenia (Stripe CLI `events resend`) nie zmienia stanu (test idempotencji na żywo).
- `cdk destroy` usuwa środowisko, a ponowny `cdk deploy` + `provision` odtwarza sklep.

## Poza zakresem
Prawdziwe płatności, integracje z sieciami alertów kartowych (Ethoca/Verifi), ML do oceny ryzyka, multi-tenant (jedna usługa dla wielu sklepów).

## Zależności
ADR-013, PRD-008 (adapter Medusa), PRD-011, PRD-014, PRD-015. Konto AWS i konto Stripe w trybie testowym (użytkownik). Domena lub subdomena demo.

## Otwarte
| # | Pytanie | Rekomendacja |
|---|---|---|
| O-1 | Region AWS | `us-east-1` (rynek US, najtańszy, wszystkie usługi) |
| O-2 | Karty testowe Stripe dla sporu i EFW | zweryfikować aktualne numery w dokumentacji Stripe przed testami e2e |
| O-3 | Storefront na ECS czy osobno (Vercel)? | ECS: jeden dostawca, pełny obraz DevOps |
| O-4 | Czy `dispute-sentinel` ma być modułem fabryki (dla każdego sklepu ze Stripe), czy tylko w tym sklepie? | moduł `ops.dispute-sentinel` w rejestrze, domyślnie wyłączony |
