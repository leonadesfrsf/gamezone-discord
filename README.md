# 🎮 GameZone – Discord Activity Starter

Ein eigener Spielebereich als Discord Activity. Enthalten sind:
- Schach (mit legalen Zügen über `chess.js`)
- Tic-Tac-Toe
- Vier gewinnt
- Socket.IO-Raum-Synchronisierung für Starts im selben Discord-Kanal

## Wichtig: Was ist schon fertig – und was muss noch eingerichtet werden?

Der Projektcode ist ein Startprojekt. Für eine echte Discord Activity muss die App im Discord Developer Portal angelegt, als Activity aktiviert und über HTTPS erreichbar gemacht werden. Die Discord-Activity-Einrichtung ist nicht dasselbe wie nur einen normalen Bot einzuladen.

Der aktuelle Mehrspieler-Code synchronisiert Spielstände als MVP. Er ist noch kein abgesichertes öffentliches Multiplayer-System: Für einen öffentlichen Release sollte die Zugprüfung serverseitig erfolgen und der Zugang zum Socket-Server abgesichert werden.

## Voraussetzungen
- Node.js 20 oder neuer
- Discord-Account und Zugriff auf das Discord Developer Portal
- Ein Discord-Testserver, auf dem du Administratorrechte hast

## 1. Projekt starten (Testmodus)

1. ZIP entpacken.
2. Im Projektordner ein Terminal öffnen.
3. `npm install` ausführen.
4. `.env.example` in `.env` kopieren.
5. In `.env` die Discord Application ID eintragen:
   `VITE_DISCORD_CLIENT_ID=DEINE_APPLICATION_ID`
6. `npm run dev` ausführen.
7. Vite zeigt eine lokale Adresse an (normalerweise `http://localhost:5173`). Der Spiele-Server läuft auf Port `3001`.

Im Browser funktioniert die App im Testmodus. Damit Freunde von anderen Geräten mitspielen können, muss der Server öffentlich erreichbar sein.

## 2. Discord-App anlegen

1. Öffne https://discord.com/developers/applications
2. Klicke auf **New Application** und nenne sie `GameZone`.
3. Kopiere die **Application ID**. Trage sie in `.env` bei `VITE_DISCORD_CLIENT_ID` ein.
4. Öffne links **Activities → Settings** und aktiviere **Enable Activities**.
5. Öffne **Activities → URL Mappings**.
6. Veröffentliche/hoste die Web-App über eine HTTPS-Adresse und trage diese Domain als Ziel für das Mapping von `/` ein.
7. Aktiviere die Plattformen, auf denen du testen möchtest.

Discords offizielle Anleitung: https://discord.com/developers/docs/activities/building-an-activity

## 3. Activity in Discord öffnen

Für den ersten Test:
1. Starte die App mit HTTPS-Hosting und trage die URL-Mapping-Domain ein.
2. Öffne Discord am Desktop oder im Browser.
3. Aktiviere in Discord unter **Benutzereinstellungen → Erweitert** den Entwicklermodus, falls nötig.
4. Betritt einen Sprachkanal.
5. Öffne den Activity-Launcher (Raketen-Symbol) und starte deine GameZone-Activity.

Discord zeigt Activities im Activity-Launcher für App-Entwickler bzw. Teammitglieder an. Damit andere Server-Mitglieder sie regulär nutzen können, muss die App passend verteilt/veröffentlicht werden.

## 4. `/play`-Befehl

Discord erstellt beim Aktivieren von Activities einen Entry-Point-Befehl (standardmäßig `Launch`). Benenne/konfiguriere diesen im Developer Portal als `play`, sofern die Oberfläche diese Option für deine App anbietet. Der Entry-Point-Befehl startet die Activity direkt. Ein normaler Chat-Input-Slash-Befehl ist nicht automatisch dasselbe wie ein Activity-Start.

## 5. Online stellen

Du brauchst Hosting für:
- die Vite-Web-App (nach `npm run build` liegt sie in `dist/`)
- den Socket.IO-Server (`node server.js`)

Der Express-Server kann nach dem Build beide Teile auf derselben Domain ausliefern. Starte dafür `npm run build` und danach `npm start`. Die Domain muss über HTTPS erreichbar sein. Wenn du Frontend und Socket.IO-Server auf getrennten Domains betreibst, setze `VITE_SOCKET_URL` vor dem Build auf die Backend-Adresse und richte dafür die passende Discord-URL-Zuordnung ein.

## Sicherheit
- Niemals Bot-Token oder Client Secret in `client/`, `.env` mit Git-Upload oder Screenshots veröffentlichen.
- Für diesen Activity-Prototyp wird kein Bot-Token benötigt.
- Teile keine geheimen Schlüssel im Chat.
- Vor öffentlicher Nutzung: serverseitige Zugprüfung, Rate-Limits, Eingabeprüfung und abgesicherte Räume ergänzen.
