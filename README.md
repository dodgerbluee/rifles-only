# Rifles Only

A browser shooter with rifles only, for you and your friends, on your own server.

![The start page: a snowy dockyard at night, and a server to join](docs/home.jpg)

## What it does

- **Last Wire**, five against five: Ember plants the Wire, Stone cuts it or holds the clock. First to six rounds, sides swap after five.
- **Battle royale** for twenty on the island of Skerry: jump with a knife, open boxes for rifles and armour plates, outlast the storm. An admin picks Skerry in the map list, or add `"skerry"` to the rotation.
- Bots fill the empty seats. A player who joins takes a bot's place.
- Nine maps that rotate, and a map studio to draw your own.
- Accounts keep a name, a look and a career record.
- Runs in a desktop browser with a mouse and keyboard. Nothing to install for players.

## Install

You need Docker with Compose. Save this as `docker-compose.yml`, or paste it into Portainer, and run `docker compose up -d`.

```yaml
services:
  lobby:
    image: ghcr.io/dodgerbluee/rifles-only:latest
    restart: unless-stopped
    environment:
      - ROLE=lobby
      - GAME_WS=ws://game:8081/ws
      - DATA_DIR=/data
    ports:
      - "8080:8080"
    volumes:
      - rifles-data:/data

  game:
    image: ghcr.io/dodgerbluee/rifles-only:latest
    restart: unless-stopped
    environment:
      - ROLE=game
      - PORT=8081
      - LOBBY_URL=http://lobby:8080
      - DATA_DIR=/data
    depends_on:
      - lobby
    volumes:
      - rifles-data:/data

volumes:
  rifles-data:
```

The **lobby** serves the page, the accounts and the server list. The **game** plays the match. Both must use the same data volume: accounts, bans and the secret they share are kept there. The [docker-compose.yml](docker-compose.yml) in this repository does the same with a `./data` folder (`FEELBOX_DATA` changes it).

| Variable | For | Meaning |
|---|---|---|
| `GAME_NAME` | game | Name in the server list. Default `Last Wire` |
| `GAME_MAP` | game | First map: `wharf`, `harbor`, `cove`, `parish`, `cut`, `dday`, `dust2`, `bastion` or `sawmill` |
| `GAME_PER_TEAM` | game | Players on a side, 1 to 8. Default 5 |
| `GAME_BOT_SKILL` | game | `easy`, `normal` or `hard` |
| `TRUSTED_PROXIES` | lobby | Address or range of your reverse proxy, such as `172.18.0.5`. See below |
| `INGEST_TOKEN` | both | Your own secret, with which the two trust each other. Leave it out, and the lobby makes one in the data volume. If the two do not share a volume, set it, or nobody can join |

## First-run setup

1. Open `http://<your server>:8080` and create your account first: **Log in**, then **Create an account**. The first account is the admin. Passwords are at least 10 characters. Everyone who plays needs an account.
2. For play over the internet, put a reverse proxy with HTTPS in front of port 8080 and let it pass WebSockets and the `Host` header. A match opened from any other address than the page's own is refused. Set `TRUSTED_PROXIES` to the proxy's address. Without it, all players behind the proxy share one sign-in limit.
3. Only an admin can kick, ban, add bots, change the map or rules (the backquote key or F10 in a match), and save studio maps on the server. To name another admin, or the first one on a server from before there were admins:

   ```sh
   docker compose exec lobby node server/admin.mjs add <username>
   ```

   `remove <username>` takes it away, and no arguments lists the admins.

A sign-in ends after 12 hours without use, after 7 days, or with **Log out**.

Ten wrong passwords for one account, or thirty from one address, stop further tries for up to 15 minutes. One address can make 20 accounts an hour.

## Backup and upgrade

All state is in the data volume: `accounts.json` (logins and bans), `career.json`, `studio-maps/`, `studio-draft.json`, `sessions.json` (who is signed in) and `ingest-token`. Stop the containers and copy the folder.

To upgrade, run `docker compose pull && docker compose up -d`. Update both containers together. A match in progress starts again. Coming from a version without admins, everyone has to log in once more, and you have to name an admin as shown above.

The containers start as root only to take over the files above from older versions, then run as user 10001. Nothing else in the folder changes owner. If that is not possible, they keep running as root and the log says so.

## Development

You need Node.js 22.

```bash
cd feelbox
npm ci
npm run dev:full
```

This starts the game on 8081, the lobby on 8080 and Vite on 5173. Open `http://localhost:5173`. Before a pull request, run `npm run build` and `npm test`.

To build and run the image from source: `docker compose -f feelbox/docker-compose.yml up --build`.

- [feelbox/README.md](feelbox/README.md): scripts and how the parts fit together
- [CONTEXT.md](CONTEXT.md): the words the game uses
- `game/` is an early Unity project, kept for reference. The game you play is in `feelbox/`.

## Licence

[PolyForm Noncommercial 1.0.0](LICENSE): free for noncommercial use, and the source is available. Parts made by others are listed in [NOTICE](NOTICE).
