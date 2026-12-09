# Przelewy24 REST API v1 — ściąga dla fabryki

Sprawdzone 2026-12-08 w oficjalnej dokumentacji: <https://developers.przelewy24.pl/> (Redoc, specyfikacja OpenAPI `https://developers.przelewy24.pl/yaml/en_documentation_1.0.yaml`, wersja dokumentu **1.0.18**). Kotwice niżej odnoszą się do tej strony.

Implementacja w fabryce:
- WooCommerce: `starters/woocommerce/mu-plugins/ecomm-p24.php` (bramka `ecomm_p24`), kopiowana do sklepu, gdy manifest ma moduł `payment.przelewy24`;
- atrapa do testów lokalnych: `starters/woocommerce/dev/fake-p24/` (nie trafia do sklepów);
- wzory podpisów w TS/JS: `starters/woocommerce/dev/fake-p24/sign.mjs`, test: `packages/generator-core/src/p24.test.ts`.

## Środowiska

| | Host | API (`/api/v1`) | Panel klienta |
|---|---|---|---|
| Sandbox | `https://sandbox.przelewy24.pl` | `https://sandbox.przelewy24.pl/api/v1` | `https://sandbox.przelewy24.pl/trnRequest/{token}` |
| Produkcja | `https://secure.przelewy24.pl` | `https://secure.przelewy24.pl/api/v1` | `https://secure.przelewy24.pl/trnRequest/{token}` |

Źródło: sekcje `servers`, [API guidelines → Development environments](https://developers.przelewy24.pl/#tag/API-guidelines), opis [transaction/register](https://developers.przelewy24.pl/#tag/Transaction-service-API/operation/registerTransaction) („Redirection to the transaction panel”).

Konto sandbox włącza się w panelu produkcyjnym („Moje konto” → „Konto SANDBOX”) dopiero po aktywacji konta produkcyjnego ([Set up and test your accounts](https://developers.przelewy24.pl/#tag/Set-up-and-test-your-accounts)).

## Uwierzytelnianie

HTTP Basic: użytkownik = `posId` (ID konta/sklepu), hasło = **klucz API** („klucz do raportów”, secretId) z panelu → „Moje dane” ([Authentication](https://developers.przelewy24.pl/#tag/Authentication), `components.securitySchemes.basicAuth`). Panel wymaga też wpisania adresów IP serwera, z którego wołamy API („Moje dane” → „Dane API i konfiguracja”).

Dane dostępowe: `merchantId` (ID sprzedawcy), `posId` (domyślnie = `merchantId`), klucz **CRC** (do podpisów), klucz API. U nas: `P24_MERCHANT_ID`, `P24_POS_ID`, `P24_CRC_KEY`, `P24_API_KEY`, `P24_SANDBOX` — tylko nazwy w repo, wartości w `.env` / menedżerze sekretów.

## Podpis (`sign`)

`sign = hex(SHA-384(JSON))`, gdzie JSON to obiekt z polami **w podanej kolejności**, liczby jako `int`, tekst jako `string`, kodowany jak `json_encode($p, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)` (w JS: `JSON.stringify`). Źródło: [Calculating Sign](https://developers.przelewy24.pl/#tag/Calculating-Sign) i opisy pól `sign` w schematach.

| Operacja | Pola JSON (kolejność) |
|---|---|
| `POST /transaction/register` | `sessionId`, `merchantId`, `amount`, `currency`, `crc` |
| `PUT /transaction/verify` | `sessionId`, `orderId`, `amount`, `currency`, `crc` |
| powiadomienie `urlStatus` | `merchantId`, `posId`, `sessionId`, `amount`, `originAmount`, `currency`, `orderId`, `methodId`, `statement`, `crc` |

Wektory kontrolne (wejścia z przykładów w dokumentacji, wynik policzony PHP 8.4 i Node — identyczny; w teście `p24.test.ts`):
- register `{"sessionId":"unique-session-id","merchantId":999999,"amount":1234,"currency":"PLN","crc":"crc-from-p24-panel"}` → `1720ad68…e08e851`
- verify `{"sessionId":"unique-session-id","orderId":999999,"amount":1234,"currency":"PLN","crc":"crc-from-p24-panel"}` → `0c46134f…21ffba9`

Uwaga: dla znaków U+2028/U+2029 PHP (bez `JSON_UNESCAPED_LINE_TERMINATORS`) i `JSON.stringify` dają różny JSON — w polach, które wysyłamy, nie występują.

## Rejestracja transakcji — `POST /api/v1/transaction/register`

Schemat `TransactionRequestBody1`. Wymagane: `merchantId` (int), `posId` (int), `sessionId` (string ≤ 100, unikalny w naszym systemie), `amount` (int, **grosze**), `currency` (`PLN`), `description` (≤ 1024), `email` (≤ 50), `country` (`PL`), `language` (`pl`), `urlReturn` (≤ 250), `sign`. Opcjonalne m.in.: `urlStatus` (≤ 250), `client` (≤ 40), `address` (≤ 80), `zip` (≤ 10), `city` (≤ 50), `phone`, `method`, `channel` (maska bitowa, 8192 = BLIK), `timeLimit` (0–99 min), `waitForResult`, `regulationAccept`, `transferLabel`, `cart`.

Odpowiedź 200: `{"data":{"token":"…"},"responseCode":0}`; 400 `{"error":"Invalid input data","code":400}`; 401 `{"error":"Incorrect authentication","code":401}`. Klienta kierujemy na `{host}/trnRequest/{token}`.

U nas: `sessionId = "{id zamówienia Woo}-{16 losowych znaków}"` (nowy przy każdej próbie płatności), `urlReturn = {ECOMM_STOREFRONT_ORIGIN}/dziekujemy/{id zamówienia}`, `urlStatus = {WP}/wp-json/ecomm/v1/p24/status`, `language = pl`.

## Powiadomienie — POST JSON na `urlStatus`

Schemat `TransactionResult` ([Notification](https://developers.przelewy24.pl/#tag/Notification)): `merchantId`, `posId`, `sessionId`, `amount` (zapłacone, grosze), `originAmount` (kwota z rejestracji), `currency`, `orderId` (int64, ID transakcji P24 — trzymać jako BIGINT/string), `methodId`, `statement`, `sign`.

- Wysyłane **tylko dla udanej płatności**; nieudane/porzucone nie dają powiadomienia ([transaction/register](https://developers.przelewy24.pl/#tag/Transaction-service-API/operation/registerTransaction)).
- Jeśli sklep nie zweryfikuje transakcji, P24 ponawia powiadomienie po 3, 5, 15, 30, 60, 150 i 450 min (± 5 min) — obsługa musi być idempotentna.
- Zalecane filtrowanie IP: 5.252.202.255, 5.252.202.254, 20.215.81.124, 193.178.213.0/24, 91.220.177.0/24, 20.215.183.48/28, 134.112.88.8/29 ([API guidelines → Server IP addresses](https://developers.przelewy24.pl/#tag/API-guidelines)).

## Weryfikacja — `PUT /api/v1/transaction/verify`

Schemat `TransactionVerificationBody`, wszystkie pola wymagane: `merchantId`, `posId`, `sessionId`, `amount`, `currency`, `orderId` (z powiadomienia), `sign`. Odpowiedź 200: `{"data":{"status":"success"},"responseCode":0}`.

**Transakcja jest potwierdzona dopiero po weryfikacji** — bez niej pieniądze nie trafiają do rozliczenia sprzedawcy ([transaction/verify](https://developers.przelewy24.pl/#tag/Transaction-service-API/operation/verifyTransaction)). Dlatego zamówienie oznaczamy jako opłacone wyłącznie po: poprawnym `sign` powiadomienia → zgodnym `merchantId`/`posId` → znanym `sessionId` zamówienia → zgodnej kwocie i walucie → udanym `transaction/verify`.

## Test połączenia — `GET /api/v1/testAccess`

Basic auth jak wyżej; 200 `{"data":true,"error":""}`, 401 przy złych danych ([testAccess](https://developers.przelewy24.pl/#tag/Additional-API-functionality/operation/testAccess)).

## Poza zakresem (jeszcze)

- Zwroty: `POST /api/v1/transaction/refund` (+ powiadomienie o zwrocie) — dziś zwrot robi się w panelu P24.
- BLIK level 0 (kod w naszym checkoucie): `POST /api/v1/paymentMethod/blik/chargeByCode` po rejestracji transakcji, wymaga `additional.PSU` (IP, userAgent) — osobny moduł.
- Lista metod do pokazania w sklepie: `GET /api/v1/payment/methods/{lang}`; wybór metody polem `method`.
- Sprawdzenie statusu bez powiadomienia: `GET /api/v1/transaction/by/sessionId/{sessionId}`.

## Test lokalny z atrapą

```bash
# w backend/.env sklepu (wartości testowe, tylko lokalnie):
#   P24_MERCHANT_ID=111111  P24_API_KEY=<losowe>  P24_CRC_KEY=<losowe>
#   P24_API_BASE=http://host.docker.internal:8096  P24_PANEL_BASE=http://localhost:8096
#   FAKE_P24_NOTIFY_REWRITE=http://localhost:8094=>http://host.docker.internal:8094
docker compose up -d   # przeładowanie zmiennych w kontenerze wordpress
docker compose -p ecomm-fake-p24 -f <fabryka>/starters/woocommerce/dev/fake-p24/compose.yml --env-file .env --profile dev-p24 up -d
```

Atrapa sprawdza Basic auth i podpisy, pokazuje stronę z przyciskiem „Zapłać”, wysyła podpisane powiadomienie i przekierowuje na `urlReturn`. Haki testowe: `POST /trnRequest/{token}/pay?tamper=sign|amount&json=1`.
