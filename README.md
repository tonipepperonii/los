# Life OS

Persönliche PWA für Ziele, Reviews (Daily/Weekly/Monthly) und Learnings, mit einem versteckten Bereich für Challenges, Belohnungen und Glaubenssätze.

- **Frontend:** statisches HTML/CSS/JS ohne Build-Schritt → GitHub Pages
- **Daten:** Firebase Firestore (mit Offline-Cache) + Firebase Auth (ein einziger Account)
- **Push-Erinnerungen:** Web Push, stündlich verschickt per GitHub Action
- **Desktop:** als App installierbar (Safari → Ablage → Zum Dock hinzufügen)

Versteckter Bereich: auf der Ziele-Seite **3× schnell auf die Überschrift „Ziele“ tippen**. Er schließt sich automatisch, sobald die App in den Hintergrund geht, und taucht nie in der URL auf.

## Sicherheit: was öffentlich ist und was nicht

| Wo | Was | Öffentlich? |
|---|---|---|
| `js/config.js` | Firebase-Web-Config, VAPID-Public-Key | ja, ist okay so |
| `firestore.rules` | deine Firebase-UID | ja, ist okay so |
| Firebase Auth | E-Mail + Passwort | **nein** |
| GitHub Secrets | Service-Account-Key, privater VAPID-Key | **nein** |

Die Firebase-Web-Config ist kein Geheimnis. Die Daten schützen die Firestore-Regeln: Lesen und Schreiben darf nur der eine Account mit deiner UID.

## Einrichtung (einmalig, ca. 20 Minuten)

### 1. Firebase-Projekt
1. [console.firebase.google.com](https://console.firebase.google.com) → **Neues Projekt**, z. B. `life-os` (Analytics nicht nötig). Der kostenlose Spark-Plan reicht.
2. **Build → Authentication → Get started → E-Mail/Passwort** aktivieren.
3. **Authentication → Users → Add user**: deine E-Mail und ein starkes Passwort. Danach die **User UID** kopieren.
4. **Authentication → Settings → User actions**: „Enable create (sign-up)“ **deaktivieren**, damit sich niemand sonst registrieren kann.
5. **Build → Firestore Database → Create database** (Region `europe-west3`, Production mode).
6. **Firestore → Rules**: den Inhalt von `firestore.rules` einfügen, `DEINE_UID` ersetzen, dann **Publish**.
7. **Projekteinstellungen → Allgemein → Meine Apps → Web-App hinzufügen** (`</>`). Das `firebaseConfig`-Objekt in `js/config.js` eintragen.

### 2. GitHub Pages
1. Repo anlegen (öffentlich geht) und pushen.
2. **Settings → Pages → Deploy from branch → `main` / root**.
3. Optional eine eigene Domain wie bei Daily (Datei `CNAME`, z. B. `life.ole-sperlich.de`).
4. **Firebase → Authentication → Settings → Authorized domains**: die Pages-Domain bzw. deine eigene Domain hinzufügen.

### 3. Push-Erinnerungen
1. VAPID-Keys lokal erzeugen: `npx web-push generate-vapid-keys`
2. Den **Public Key** in `js/config.js` bei `VAPID_PUBLIC_KEY` eintragen.
3. Firebase → **Projekteinstellungen → Dienstkonten → Neuen privaten Schlüssel generieren** (JSON-Datei).
4. GitHub → **Settings → Secrets and variables → Actions → New repository secret**:
   - `FIREBASE_SERVICE_ACCOUNT`: kompletter Inhalt der JSON-Datei (danach die Datei lokal löschen)
   - `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`: aus Schritt 1
   - `VAPID_SUBJECT`: `mailto:deine@mail.de`
5. iPhone: die Seite in Safari öffnen → Teilen → **Zum Home-Bildschirm**, die App von dort öffnen und anmelden → Einstellungen → **Auf diesem Gerät aktivieren**.
6. Testen: GitHub → **Actions → Review-Erinnerungen → Run workflow** mit Häkchen bei „Test-Push“.

Uhrzeiten und Wochentag stellst du in der App unter Einstellungen ein. Erinnert wird nur, wenn das jeweilige Review noch offen ist.

### 4. Alte Daily-Daten übernehmen (optional)
In der alten Daily-App: Settings → **Daten exportieren**. In Life OS: Einstellungen → **Backup importieren** → die Datei wählen.

## Backup
Einstellungen → **Backup herunterladen** lädt alle Daten als JSON-Datei herunter. Die Datei z. B. monatlich auf die eigene Festplatte oder ein NAS legen. Importieren überschreibt nur Einträge mit gleicher ID und löscht nichts.

## Updates ausrollen
Nach Änderungen an App-Dateien in `sw.js` die `VERSION` erhöhen (z. B. `v2`), sonst behalten installierte Apps die alte Version aus dem Cache. Neue Dateien zusätzlich in `STATIC_FILES` eintragen.

## Lokal starten
```bash
python3 -m http.server 8000
# → http://localhost:8000  (localhost muss in Firebase unter Authorized domains stehen, ist es standardmäßig)
```

## Datenmodell (Firestore)
| Collection | Inhalt |
|---|---|
| `goals` | title, description, area, status (aktiv/erreicht/archiviert) |
| `daily` | Dokument-ID = Datum; `sleep/nahrung/bewegung/soziales/ziele/stress: {rating, notes}` (Format der Daily-App) |
| `reviews` | type (weekly/monthly), period (`2026-W50` / `2026-12`), title, sections[{heading, html}] |
| `templates` | type, name, sections[{kind: text, heading} \| {kind: goals}] |
| `learnings` | title, html, area, pinned |
| `beliefs` | title, description, area |
| `challenges` | week (`2026-W50`), title, done |
| `rewards` | title, redeemedAt (null = noch offen) |
| `meta/settings` | Lebensbereiche, Erinnerungs-Einstellungen |
| `meta/reminderState` | letzte verschickte Erinnerungen (schreibt die Action) |
| `pushSubscriptions` | Push-Abos der Geräte |

Punktestand = erledigte Challenges − 10 × eingelöste Belohnungen.
