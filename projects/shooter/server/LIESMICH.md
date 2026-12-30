# Bruchbude-Server

Echtzeit-Server für den Shooter auf aenesche.de/projects/shooter. Supabase prüft nur das Login, alles andere rechnet dieser Server.

**Installieren oder aktualisieren** (Debian mit Docker, als normaler Benutzer):

```bash
curl -fsSL https://raw.githubusercontent.com/Aenesche/aenesche.de/main/projects/shooter/server/install.sh | bash
```

Zum Aktualisieren denselben Befehl nochmal ausführen. Bestenliste, Münzen und Skins bleiben dabei erhalten.

**Öffentlich machen:** `sudo tailscale funnel --bg 8090`. Ausschalten: `sudo tailscale funnel reset`.

**Räume:** Jeder Modus bekommt bei Bedarf einen eigenen Raum, volle Räume bekommen Nachbarn. Leere Räume schließen nach einer Minute. Eigene Spiele laufen über einen Code mit vier Buchstaben, dort und beim Üben gibt es keine Münzen und keine Einträge in der Bestenliste.

**Nützlich**

- Status: `http://SERVER-IP:8090`, als JSON unter `/status`, Bestenliste unter `/top`
- Meldungen: `sudo docker logs -f bruchbude`
- Stoppen / starten: `sudo docker stop bruchbude` / `sudo docker start bruchbude`
- Bestenliste (`stats.json`) und Konten mit Münzen und Skins (`konten.json`) liegen im Docker-Volume `bruchbude-data`

**Sichern** (legt den Ordner `bruchbude-sicherung` an):

```bash
sudo docker cp bruchbude:/data ./bruchbude-sicherung
```

Zurückspielen: Server stoppen, `sudo docker cp ./bruchbude-sicherung/. bruchbude:/data`, Server starten.

**Einstellungen** als Umgebungsvariablen (`docker run -e ...`): `MAX_HUMANS` (64 je Raum), `MAX_ROOMS` (10), `CHAOS_BOTS` (200), `CHAOS_MAX_BOTS` (500), `ORIGINS`, `BANNED_UIDS`, `CONN_PER_MIN` (60).

`DEV_AUTH=1` erlaubt Testlogins für Lasttests und ist im Docker-Image gesperrt.
