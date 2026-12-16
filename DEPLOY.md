# Deploying Share your quizz

Everything runs with Docker Compose: the database (MariaDB), the backend (NestJS), the frontend
(Angular served by nginx), and phpMyAdmin on demand. The HTTPS reverse proxy (Synology or any other)
stays outside the project.

## What to back up

Everything else can be rebuilt from this repository:

- the `.env` file (secrets);
- the database: a regular dump (see below);
- the media folder (`MEDIA_HOST_PATH`, `./data/media` by default).

## Installing on a new server

1. Install Docker (on Synology: Container Manager) and Git.
2. Clone the repository and go into its folder.
3. Create `.env` from `.env.example` and fill in the values.
4. Create the data folders: `mkdir -p data/db data/db-init data/media`. Docker usually creates
   missing folders itself, but not on Synology ("Bind mount failed: ... does not exist").
5. Restore the data:
   - copy a `.sql` dump into `data/db-init/`: it is imported automatically on the first start
     (`data/db` must be empty). It must be readable by everyone: `chmod 644`;
   - copy the media into `data/media/` (it must contain `quizzesMedias/...`).
   - a dump from before December 2026 needs the upgrade script: see
     [Upgrading a database from an older version](#upgrading-a-database-from-an-older-version).
6. Give the media folder to the backend, which runs as the user with uid 1000:

       sudo chown -R 1000:1000 data/media
       sudo chmod -R u+rwX,go+rX data/media

   Without it, adding a medium fails with `EACCES: permission denied` in the backend's logs.
   On Synology, if that error stays, the folder's ACLs win over these rights: remove them with
   `sudo find data/media -exec synoacltool -del {} \;` and run the two commands again.
   Check: `docker compose exec backend sh -c 'touch /var/www/media/t && rm /var/www/media/t && echo OK'`
7. Start: `docker compose up -d --build`
8. Configure the reverse proxy:
   - `www.your-domain` -> port `FRONTEND_HOST_PORT` (8414 by default). Other names may point to
     the same port (`your-domain` without www, the server's IP): the frontend redirects them to
     `FRONTEND_URL`, the only address the API accepts. The proxy must pass the original `Host`
     header (Synology's does);
   - `api.your-domain` -> port `BACKEND_HOST_PORT` (8413 by default), **with WebSocket support enabled**
     (live games use Socket.IO on `/socket.io/`).
   - the proxy must send the `X-Forwarded-For` header (`TRUST_PROXY=1` in `.env`):
     login and account routes are limited to 10 requests per minute and per IP, and
     without it every visitor would share the proxy's IP.

The frontend calls the API URL set in `frontend_angular/src/environments/environment.ts`:
change it if you deploy on your own domain.

## Updating

    git pull
    docker compose up -d --build

Only the containers whose code changed are recreated. The database and the media are left untouched.
When a release adds an SQL script in `deploy/`, run it first (see below).

## Upgrading a database from an older version

Production runs with `DB_SYNCHRONIZE=false`: the backend never changes the tables by itself.
The scripts in `deploy/` do it. They can be run again safely.

| Script | Brings |
| --- | --- |
| `deploy/upgrade-2026-12-new-game.sql` | unique usernames and e-mails, media options of the questions, leaderboards |

1. Back up the database (dump below) and stop the old backend.
2. Start the database alone: `docker compose up -d db`
3. Run the script:

       docker compose exec -T db sh -c 'mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" share_your_quizz' < deploy/upgrade-2026-12-new-game.sql

   (or paste it in phpMyAdmin, SQL tab). Its first two queries list duplicate usernames and
   e-mails: if they show rows, the next step fails; sort out those accounts and run it again.
4. Check that the media paths stored in the database start with the backend's `MEDIA_PATH`
   (`/var/www/media` in the container): the backend refuses to read or delete anything outside it.

       SELECT DISTINCT LEFT(file_path, 40) FROM media;

   If they start with another folder, rewrite the prefix, e.g.:

       UPDATE media SET file_path = REPLACE(file_path, '/old/folder/', '/var/www/media/');

5. Start everything: `docker compose up -d --build`

## After a deployment: checks

- [ ] Log in, open a quizz, upload an image and a sound to a question.
- [ ] Register a test account: the confirmation e-mail arrives and its link works.
- [ ] Start a game and join it from a phone **on mobile data** (not the same Wi-Fi): this checks the
      reverse proxy and its WebSocket support.
- [ ] Play two questions with sound and video: the media play, the animations run.
- [ ] Save the scores into a new leaderboard, open it from the quizzes list.
- [ ] In phpMyAdmin, `SELECT ip FROM leaderboard_entry` shows the players' IPs, not the proxy's
      (otherwise check `TRUST_PROXY` and the proxy's `X-Forwarded-For` header).
- [ ] Delete the test leaderboard and the test account.

## Administration

- phpMyAdmin: `docker compose --profile admin up -d phpmyadmin`, then http://your-server:8415
  (user `root`, password `DB_ROOT_PASS`). Stop it afterwards: `docker compose stop phpmyadmin`.
- Backend logs: `docker compose logs -f backend`
- Database dump:

      docker compose exec db sh -c 'mariadb-dump -uroot -p"$MARIADB_ROOT_PASSWORD" --single-transaction share_your_quizz' > dump.sql
