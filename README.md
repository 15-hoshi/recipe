# Recipe App

Mobile and desktop recipe web app with a photo wall, recipe detail editor, image uploads, category filters, ingredient search, and PostgreSQL persistence.

## Stack

- React + Vite
- Express API
- PostgreSQL
- Docker Compose
- GitHub Actions + GitHub Container Registry

## Local Development

```bash
docker compose up -d --build
```

Open:

- Web: http://localhost:5173
- API: http://localhost:3000
- PostgreSQL: localhost:5432

## Production With Prebuilt Image

GitHub Actions builds and pushes this image:

```text
ghcr.io/15-hoshi/recipe:latest
```

On your server:

```bash
cp .env.example .env
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
```

Change `POSTGRES_PASSWORD` in `.env` before running a public server.

## Database

The API creates the `recipes` table automatically on startup. If the table is empty, it seeds the current sample recipes.

Deleting a recipe is a soft delete. The row stays in PostgreSQL and gets a `deleted_at` timestamp. The app only displays rows where `deleted_at` is empty.

## Useful Commands

```bash
docker compose ps
docker compose logs -f api
docker compose logs -f web
docker compose down
```

Check database data:

```bash
docker compose exec db psql -U recipe_user -d recipe_app
```
