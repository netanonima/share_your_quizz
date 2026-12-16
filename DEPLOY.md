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
4. Restore the data:
   - copy a `.sql` dump into `data/db-init/`: it is imported automatically on the first start;
   - copy the media into `data/media/` (it must contain `quizzesMedias/...`).
5. Start: `docker compose up -d --build`
6. Configure the reverse proxy:
   - `www.your-domain` -> port `FRONTEND_HOST_PORT` (8414 by default);
   - `api.your-domain` -> port `BACKEND_HOST_PORT` (8413 by default), **with WebSocket support enabled** (live games).
   - the proxy must send the `X-Forwarded-For` header (`TRUST_PROXY=1` in `.env`):
     login and account routes are limited to 10 requests per minute and per IP, and
     without it every visitor would share the proxy's IP.

The frontend calls the API URL set in `frontend_angular/src/environments/environment.ts`:
change it if you deploy on your own domain.

## Updating

    git pull
    docker compose up -d --build

Only the containers whose code changed are recreated. The database and the media are left untouched.

## Administration

- phpMyAdmin: `docker compose --profile admin up -d phpmyadmin`, then http://your-server:8415
  (user `root`, password `DB_ROOT_PASS`). Stop it afterwards: `docker compose stop phpmyadmin`.
- Backend logs: `docker compose logs -f backend`
- Database dump:

      docker compose exec db sh -c 'mariadb-dump -uroot -p"$MARIADB_ROOT_PASSWORD" --single-transaction share_your_quizz' > dump.sql
