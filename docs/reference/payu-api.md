# PayU REST API 2.1 — ściąga dla fabryki

Sprawdzone 2026-12-09 w oficjalnej dokumentacji PayU Europe:
- [Authorize and Order](https://developers.payu.com/europe/docs/payment-flows/auth-and-order/) — OAuth, tworzenie zamówienia, odpowiedź, pobranie zamówienia, kody statusów;
- [Payment Lifecycle](https://developers.payu.com/europe/docs/payment-flows/lifecycle/) — statusy, powiadomienia, podpis;
- [API Reference](https://developers.payu.com/europe/api/) (Redoc „PayU GPO Europe REST API 2.1.0”) — schematy pól, publiczne POS-y testowe;
- [Sandbox Environment](https://developers.payu.com/europe/docs/testing/sandbox/) — dane sandboxa, karty testowe;
- oficjalne SDK PHP [PayU-EMEA/openpayu_php](https://github.com/PayU-EMEA/openpayu_php) (`lib/OpenPayU/Util.php`, commit `3da9e0d`, 2026-09-18) — weryfikacja podpisu i obsługiwane algorytmy.

Implementacja w fabryce:
- WooCommerce: `starters/woocommerce/mu-plugins/ecomm-payu.php` (bramka `ecomm_payu`), kopiowana do sklepu, gdy manifest ma moduł `payment.payu`;
- atrapa do testów lokalnych: `starters/woocommerce/dev/fake-payu/` (nie trafia do sklepów);
- podpis w JS: `starters/woocommerce/dev/fake-payu/sign.mjs`, test: `packages/generator-core/src/payu.test.ts`.

## Środowiska

| | Host | OAuth | API |
|---|---|---|---|
| Sandbox | `https://secure.snd.payu.com` | `/pl/standard/user/oauth/authorize` | `/api/v2_1/…` |
| Produkcja | `https://secure.payu.com` | `/pl/standard/user/oauth/authorize` | `/api/v2_1/…` |

Źródło: API Reference (sekcje „Production Server” / „Sandbox Test Server” przy każdej operacji) i Authorize and Order („If you want to send a request on the sandbox (test) environment, use the https://secure.snd.payu.com URL instead”). Konto sandbox: rejestracja w `https://secure.snd.payu.com/cp/register`, panel `https://merch-prod.snd.payu.com/user/login`, status `https://status.snd.payu.com/`.

### Publiczne POS-y testowe (opublikowane w dokumentacji — nie są sekretem)

| | POS ID (`pos_id`) = `client_id` | Drugi klucz (MD5) | `client_secret` |
|---|---|---|---|
| Sandbox, PLN ([Sandbox](https://developers.payu.com/europe/docs/testing/sandbox/), [API → Sandbox Environment](https://developers.payu.com/europe/api/)) | `300746` | `b6ca15b0d1020e8094d9b5f8d163db54` | `2ee86a66e5d97e3fadc400c9f19b065d` |
| Produkcja, „Public Test POS” ([API → Production Environment](https://developers.payu.com/europe/api/)) | `145227` | `13a980d4f851f3d9a1cfc792fb1f5e50` | `12f071174cb7eb79d4aac5bc2f07563f` |

Sandbox ma też POS-y BGN (`404815`) i RON (`491057`). Publiczny POS wystarcza do przekierowania na stronę płatności, ale jest współdzielony — `extOrderId` musi być unikalny (u nas losowy sufiks), a powiadomienia trafiają na nasz `notifyUrl` tylko, gdy jest osiągalny z internetu. Zwroty i pełny zestaw endpointów wymagają własnego konta sandbox. Karta testowa z pozytywną autoryzacją: `4444333322221111`, 12/29, CVV 123.

W fabryce: `PAYU_POS_ID`, `PAYU_CLIENT_ID` (domyślnie = POS ID), `PAYU_CLIENT_SECRET`, `PAYU_MD5_KEY` (drugi klucz), `PAYU_SANDBOX` — tylko nazwy w repo, wartości w `.env` / menedżerze sekretów.

## OAuth — `POST /pl/standard/user/oauth/authorize`

`Content-Type: application/x-www-form-urlencoded` (bez niego 401), pola: `grant_type=client_credentials`, `client_id`, `client_secret` (z punktu płatności w panelu). Odpowiedź 200:

```json
{"access_token":"7eb55bcf-…","token_type":"bearer","refresh_token":"…","expires_in":43199,"grant_type":"client_credentials"}
```

„Generated access token is valid for 43199 seconds.” Dalej `Authorization: Bearer <access_token>`. Inne typy (`trusted_merchant`, `partner`) nas nie dotyczą.

U nas: token w transiencie WordPressa do `expires_in − 120 s`; na 401 z API — jedna ponowna próba ze świeżym tokenem.

## Utworzenie zamówienia — `POST /api/v2_1/orders`

`Content-Type: application/json`, Bearer. Wymagane: `customerIp` (IPv4/IPv6), `merchantPosId` (string; musi być zgodny z POS tokenu — inaczej `ERROR_INCONSISTENT_MERCHANT_POS_ID`), `description` (≤ 4000), `currencyCode` (ISO 4217), `totalAmount` (**string, w groszach**), `products[]` (`name`, `unitPrice` string w groszach, `quantity` string). Opcjonalne m.in.: `notifyUrl` (≤ 1024), `continueUrl` (≤ 1024), `extOrderId` (≤ 1024, **unikalny w obrębie POS**; duplikat → „Order already exists”), `buyer` (`email`, `phone`, `firstName`, `lastName`, `language`), `validityTime` (s, domyślnie 86400), `visibleDescription` (≤ 80), `payMethods`, `settings`.

Odpowiedź: **HTTP 302** z nagłówkiem `Location` = `redirectUri` i treścią JSON (klient HTTP nie może podążać za przekierowaniem — inaczej dostaje HTML 200):

```json
{"status":{"statusCode":"SUCCESS"},"redirectUri":"…","orderId":"WZHF5FFDRJ140731GUEST000P01","extOrderId":"…"}
```

`201 Created` bez `redirectUri` występuje przy płatności bez przekierowania (np. token karty) — u nas traktowane jako błąd. Klienta kierujemy na `redirectUri` (język strony: `buyer.language` albo `&lang=pl`).

U nas: `extOrderId = "{id zamówienia Woo}-{12 losowych znaków}"` (nowy przy każdej próbie), `continueUrl = {ECOMM_STOREFRONT_ORIGIN}/dziekujemy/{id}`, `notifyUrl = {WP}/wp-json/ecomm/v1/payu/notify`, `products` = pozycje + wysyłka + opłaty (kaucja) brutto w groszach, a gdy suma nie równa się `totalAmount` — jedna pozycja „Zamówienie N”. `wp_remote_request` z `redirection => 0`.

## Statusy i powiadomienia

Statusy: `NEW` (w GET), `PENDING`, `WAITING_FOR_CONFIRMATION` (gdy wyłączony automatyczny odbiór — trzeba zrobić capture albo anulować), `COMPLETED` („Payment has been accepted”), `CANCELED` (klient nie został obciążony).

Powiadomienia ([Payment Lifecycle → Notifications](https://developers.payu.com/europe/docs/payment-flows/lifecycle/)):
- POST JSON na `notifyUrl` dla `PENDING`, `WAITING_FOR_CONFIRMATION`, `COMPLETED`, `CANCELED`; asynchronicznie, mogą przychodzić wielokrotnie z tym samym statusem;
- PayU oczekuje **HTTP 200**; inny kod = ponowienie (20 prób: od razu, potem 1, 2, 5, 10, 30 min, 1, 2, 3, 6, 9, 12, 15, 18, 21, 24, 36, 48, 60, 72 h);
- „After your system receives a notification with the status COMPLETED, instruct it to ignore any further notifications.”;
- treść: `{"order":{orderId, extOrderId, orderCreateDate, notifyUrl, customerIp, merchantPosId, description, currencyCode, totalAmount, buyer, payMethod:{type}, products, status}, "localReceiptDateTime": "…" (tylko COMPLETED), "properties":[{"name":"PAYMENT_ID","value":"…"}]}` — `PAYMENT_ID` to „Trans ID” z wyciągów;
- powiadomienia o zwrotach idą na ten sam `notifyUrl` (`{orderId, extOrderId, refund:{…}}`);
- IP do filtrowania — produkcja: 185.68.12.10, .11, .12, .26, .27, .28; sandbox: 185.68.14.10, .11, .12, .26, .27, .28.

## Podpis powiadomienia — nagłówek `OpenPayu-Signature`

```
OpenPayu-Signature: sender=checkout;signature=d47d8a771d558c29285887febddd9327;algorithm=MD5;content=DOCUMENT
```

(PayU wysyła też `X-OpenPayU-Signature` o tej samej treści.) Weryfikacja wg dokumentacji: `expected = md5(surowa_treść_powiadomienia + drugi_klucz)`, porównanie z `signature`. Algorytm bierzemy z pola `algorithm`; dokumentacja pokazuje tylko `MD5`, oficjalne SDK (`OpenPayU_Util::verifySignature`) akceptuje `MD5`, `SHA`/`SHA-256` (→ sha256), `SHA-1`, `SHA-384`, `SHA-512` i liczy `hash($algo, $message . $signatureKey)` z `hash_equals` — tak samo robi nasza bramka. Liczymy z **surowej** treści (nie z ponownie zakodowanego JSON).

Dokumentacja nie publikuje kompletnego wektora (treść + klucz + podpis). Wektory w `payu.test.ts` są policzone PHP 8.4 (`md5()`, `hash('sha256')`) dla treści z testu i drugiego klucza publicznego POS-a sandbox — sprawdzają zgodność JS i PHP, nie z serwerem PayU.

## Pobranie zamówienia — `GET /api/v2_1/orders/{orderId}`

Bearer, **bez treści** (GET z body → 403). Odpowiedź: `{"orders":[{… "status":"COMPLETED"}],"status":{"statusCode":"SUCCESS"},"properties":[{"name":"PAYMENT_ID",…}]}`. Model zamówienia jest ten sam co w powiadomieniu. Dokumentacja nie wymaga sprawdzania statusu GET-em po powiadomieniu (podpis wystarcza) — bramka tego nie robi; atrapa endpoint udostępnia.

## Jak bramka oznacza zamówienie

Opłacone wyłącznie po: poprawnym podpisie (drugi klucz) → zgodnym `merchantPosId` → znanym `extOrderId` zamówienia → zgodnym `orderId` PayU (zapisanym przy tworzeniu) → statusie `COMPLETED` → zgodnej kwocie (`totalAmount` = kwota próby = suma zamówienia) i walucie. Wtedy `payment_complete(orderId PayU)` + notatka z Trans ID i metodą.
- Zamówienie już opłacone albo ten sam status ponownie → 200 bez zmian (idempotencja).
- `CANCELED` → notatka; gdy to ostatnia próba i zamówienie `pending`/`on-hold` → status `failed` (klient może zapłacić ponownie).
- `PENDING` → notatka; `WAITING_FOR_CONFIRMATION` → notatka „odbierz płatność w panelu / włącz automatyczny odbiór”.
- Zły podpis → 400 + notatka (gdy da się ustalić zamówienie); niezgodna kwota/waluta/POS/orderId → 400 + notatka (PayU ponawia, zamówienie zostaje `pending`).

## Oficjalna wtyczka WooCommerce

„PayU GPO Payment for WooCommerce” (`woo-payu-payment-gateway` 2.12.3 na wordpress.org, aktualizacja 2026-11-30; kod: [PayU-EMEA/woo-payu-payment-gateway](https://github.com/PayU-EMEA/woo-payu-payment-gateway)) — wiele metod (lista banków, karta, BLIK, raty, Klarna…). Nie używamy jej domyślnie: klucze trzyma w bazie (panel), a powrót prowadzi na stronę zamówienia WordPressa, nie na storefront headless. Do rozważenia, gdy klient potrzebuje metod wybieranych w checkoucie (white-label) albo zwrotów z panelu Woo.

## Poza zakresem (jeszcze)

- Zwroty: `POST /api/v2_1/orders/{orderId}/refunds` — dziś w panelu PayU (powiadomienie o zwrocie dopisuje tylko notatkę).
- Wybór metody w naszym checkoucie (`GET /api/v2_1/paymethods`, `payMethods` w zamówieniu), BLIK level 0, karty (Secure Form).
- Capture/anulowanie dla POS-ów bez automatycznego odbioru (`POST …/captures`, `DELETE /orders/{id}`).
- Filtrowanie IP powiadomień (opcjonalne; podpis wystarcza).

## Test lokalny z atrapą

```bash
# w backend/.env sklepu (wartości testowe, tylko lokalnie):
#   PAYU_POS_ID=300999  PAYU_CLIENT_SECRET=<losowe>  PAYU_MD5_KEY=<losowe>
#   PAYU_API_BASE=http://host.docker.internal:8097  FAKE_PAYU_PUBLIC_BASE=http://localhost:8097
#   FAKE_PAYU_NOTIFY_REWRITE=http://localhost:8094=>http://host.docker.internal:8094
docker compose up -d wordpress   # przeładowanie zmiennych w kontenerze wordpress
docker compose -p ecomm-fake-payu -f <fabryka>/starters/woocommerce/dev/fake-payu/compose.yml --env-file .env --profile dev-payu up -d
```

Atrapa sprawdza OAuth (form-urlencoded, client_id/secret), Bearer i pola zamówienia, odpowiada 302 + JSON z `redirectUri` na swoją stronę `/pay/{orderId}` z przyciskiem „Zapłać”, wysyła podpisane (MD5, drugi klucz) powiadomienie `COMPLETED` i przekierowuje na `continueUrl`. Haki testowe: `POST /pay/{orderId}?status=CANCELED|PENDING`, `?tamper=sign|amount`, `?algorithm=SHA-256`, `&json=1`; ponowne „Zapłać” wysyła powiadomienie jeszcze raz; `GET /__state`.
