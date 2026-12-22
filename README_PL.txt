REALORBIT – MULTIPLAYER DEMO
============================

To jest niezależny, oryginalny prototyp gry przeglądarkowej inspirowanej
klasycznymi kosmicznymi MMO. Nie zawiera kodu, grafiki ani plików DarkOrbit.

WYMAGANIA
- Node.js 18 lub nowszy
- Hosting obsługujący aplikacje Node.js i WebSocket (WSS)

URUCHOMIENIE LOKALNE
1. Rozpakuj ZIP.
2. Otwórz terminal w katalogu projektu.
3. Uruchom: npm install
4. Uruchom: npm start
5. Otwórz: http://localhost:3000
6. Otwórz stronę w drugiej karcie/przeglądarce, wybierz inną frakcję i dołącz,
   aby przetestować multiplayer.

STEROWANIE
- WASD lub strzałki: lot
- Mysz: kierunek statku
- Kliknięcie: laser (atak najbliższego wrogiego pilota w zasięgu)
- Spacja: rakieta (prototypowy atak)

FRKCJE
EA – Earth Alliance (niebieska)
MD – Mars Dominion (czerwona)
VS – Venus Syndicate (zielona)

WDROŻENIE
Wgraj cały projekt na hosting obsługujący Node.js. Hosting statyczny typu
GitHub Pages nie uruchomi pliku server.js ani WebSocket. Ustaw zmienną PORT,
jeśli hosting wymaga własnego portu. Włącz HTTPS/WSS na hostingu produkcyjnym.

WEBADOR
Darmowy Webador może pozostać stroną informacyjną. Umieść na nim zwykły
przycisk/link prowadzący do publicznego adresu gry, np. https://gra.twojadomena.pl.
Nie zakładaj, że darmowy plan pozwoli osadzić grę w iframe.

WAŻNE OGRANICZENIA DEMO
- To prototyp: nie ma rejestracji, trwałych kont, bazy danych ani czatu.
- Stan gry jest pamięciowy i znika po restarcie serwera.
- Ruch klienta jest uproszczony; przed publicznym uruchomieniem potrzebne są
  walidacja serwerowa, zabezpieczenia przed oszustwami, limity, autoryzacja,
  trwała baza danych i testy obciążeniowe.
- Atak jest demonstracyjny i rozliczany przez serwer w zasięgu 430 jednostek.
- Nie używaj zasobów DarkOrbit bez odpowiedniej licencji/zgody.

Projekt ma charakter demonstracyjny, nie jest gotowym produktem MMO.
