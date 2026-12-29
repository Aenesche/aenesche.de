# Bruchbude-Server

Echtzeit-Server für den Shooter auf aenesche.de/projects/shooter. Supabase prüft nur das Login, alles andere rechnet dieser Server.

**Installieren oder aktualisieren** (Debian mit Docker, als normaler Benutzer):

```bash
curl -fsSL https://raw.githubusercontent.com/Aenesche/aenesche.de/main/projects/shooter/server/install.sh | bash
```

**Öffentlich machen:** `sudo tailscale funnel --bg 8090`. Ausschalten: `sudo tailscale funnel reset`.

**Nützlich**

- Status: `http://SERVER-IP:8090`, als JSON unter `/status`, Bestenliste unter `/top`
- Meldungen: `sudo docker logs -f bruchbude`
- Stoppen / starten: `sudo docker stop bruchbude` / `sudo docker start bruchbude`
- Bestenliste liegt im Docker-Volume `bruchbude-data`

**Einstellungen** als Umgebungsvariablen (`docker run -e ...`): `MAX_HUMANS` (64), `LIVE_BOTS` (16), `CHAOS_BOTS` (200), `CHAOS_MAX_BOTS` (500), `ORIGINS`, `BANNED_UIDS`, `CONN_PER_MIN` (60).

`DEV_AUTH=1` erlaubt Testlogins für Lasttests und ist im Docker-Image gesperrt.
