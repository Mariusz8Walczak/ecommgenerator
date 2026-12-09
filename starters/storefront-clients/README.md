# starters/storefront-clients

Warianty `storefront/app/lib/commerce.server.ts` dla repo sklepu — generator kopiuje jeden z nich
w zależności od platformy w manifeście (`<platforma>.commerce.server.ts`, w braku adaptera `mock.…`).
Zmienne środowiskowe czyta storefront w czasie działania, nigdy generator.
