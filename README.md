# Share your quizz

![](https://img.shields.io/github/stars/netanonima/share_your_quizz.svg?style=flat-square)

Free web application to create quizzes (multiple choice questions) and play them in live online games.

I encourage people who want to use the application to run their own instance. Without financial support, and in case of heavy use, I will limit the use of my instance on [share-your-quizz.ch](https://www.share-your-quizz.ch).

Please read the [license](LICENSE) and comply with it.

## Contents

- [Technologies used](#technologies-used)
- [Installation with Docker](#installation-with-docker)
- [Local development](#local-development)
- [Adding translations](#adding-translations)
- [Usage without installation](#usage-without-installation)
- [Author](#author)
- [Donate](#donate)
- [License](#license)

## Technologies used

- Backend: [NestJS](https://nestjs.com/), [TypeORM](https://typeorm.io/), [MariaDB](https://mariadb.org/), [ffmpeg](https://ffmpeg.org/) and [sharp](https://sharp.pixelplumbing.com/) for media
- Frontend: [Angular](https://angular.dev/) and [Angular Material](https://material.angular.dev/), available in English, French, German, Italian and Spanish
- API: [REST](https://en.wikipedia.org/wiki/Representational_state_transfer) and [Socket.IO](https://socket.io/) for live games
- Deployment: [Docker Compose](https://docs.docker.com/compose/)

## Installation with Docker

The recommended way to run your own instance. You only need [Docker](https://docs.docker.com/get-docker/).

```bash
git clone https://github.com/netanonima/share_your_quizz.git
cd share_your_quizz
cp .env.example .env    # then edit .env
docker compose up -d --build
```

This starts the database, the backend and the frontend. See [DEPLOY.md](DEPLOY.md) for the full procedure
(reverse proxy, backups, updates, phpMyAdmin).

### Trying it locally

`compose.local.yaml` starts a complete local environment, with test settings and no `.env` file needed:

```bash
docker compose -f compose.local.yaml up -d --build
```

- Site: [localhost:8080](http://localhost:8080)
- API: [localhost:3000](http://localhost:3000)
- phpMyAdmin: [localhost:8081](http://localhost:8081) (user `root`, password `root`)

To start from existing data, put a `.sql` dump in `local-data/db-init/` and the media in `local-data/media/` before the first start.
E-mails are disabled locally: confirm new accounts by setting `account_confirmed_on` in the `user` table.

## Local development

Requirements: Node.js 24, a MariaDB (or MySQL) database called `share_your_quizz`, and ffmpeg
(`sudo apt install ffmpeg` on Linux, `choco install ffmpeg` on Windows; `which ffmpeg` / `where ffmpeg` gives its path).

### Backend

```bash
cd backend
cp .env.example .env    # then set your values (database, JWT_SECRET, FFMPEG_PATH...)
npm install
npm run start:dev
```

The API listens on [localhost:3000](http://localhost:3000).

### Frontend

```bash
cd frontend_angular
npm install
npx ng serve
```

The site is available on [localhost:4200](http://localhost:4200) and uses the API on `http://localhost:3000`
(see `src/environments/environment.development.ts`). The production API URL is set in `src/environments/environment.ts`.

A production build (all languages) is created with `npx ng build --localize` in `dist/frontend/browser/`.
The nginx configuration used by the Docker image (`frontend_angular/docker/default.conf.template`) shows how to serve it.

## Adding translations

```bash
cd frontend_angular
npx ng extract-i18n --format=json --out-file src/locale/messages.json
```

## Usage without installation

[share-your-quizz.ch](https://www.share-your-quizz.ch)

I reserve the right to limit or even remove the use of this instance. Prefer running your own.

## Author

[netanonima (Flavio Bertolini)](https://github.com/netanonima)

## Donate

If you like this project and wish to say thanks - I'm always open to a coffee! :coffee:

<a href="https://www.buymeacoffee.com/netanonima" target="_blank"><img src="https://www.buymeacoffee.com/assets/img/custom_images/black_img.png" alt="Buy Me A Coffee" width='180px' ></a>

## License

[LICENSE](LICENSE)
