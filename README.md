# FamilyTree

A modern, dockerized web application for creating, managing, and visualizing family trees. Build comprehensive genealogical records with an intuitive interface and powerful relationship tracking.

## Features

- 🌳 **Family Tree Visualization** - Interactive diagrams displaying family relationships and hierarchies
- 👥 **Member Management** - Add, edit, and delete family members with detailed information
- 🔗 **Relationship Tracking** - Track marriages, children, siblings, parents, and extended family connections
- 🔍 **Search & Filtering** - Quickly find family members by name, generation, or other attributes
- 📤 **Data Export** - Export your family tree to multiple formats for sharing and backup
- 🐳 **Fully Dockerized** - Single command setup with Docker Compose
- 🔒 **Private by default** - Runs on your own machine and is reachable from it only; no accounts, nothing leaves your computer

## Tech Stack

| Component            | Technology                                                |
| -------------------- | --------------------------------------------------------- |
| **Frontend**         | React 19 + TypeScript (Vite, Tailwind CSS, React Flow)    |
| **Backend**          | Node.js with Express 5 (TypeScript)                       |
| **Database**         | PostgreSQL 17 (Prisma ORM)                                |
| **Containerization** | Docker & Docker Compose                                   |

## Prerequisites

- **Docker** (version 20.10 or higher)
- **Docker Compose** v2 (version 2.20 or higher). The commands below use `docker-compose`; if you only have the Compose plugin, type `docker compose` instead.
- At least 2GB of available RAM

## Quick Start

### 1. Clone the Repository

```bash
git clone <your-repo-url>
cd FamilyTree
```

### 2. Configure Environment Variables

Copy the template and choose a database password:

```bash
cp .env.example .env
```

Open `.env` and set `DB_PASSWORD` to a long random value (for example the output of `openssl rand -hex 24`). Everything else has a working default:

```env
# Database
DB_HOST=postgres
DB_PORT=5432
DB_NAME=familytree
DB_USER=familytree_user
DB_PASSWORD=

# Server
NODE_ENV=production
PORT=3000

# Optional
LOG_LEVEL=info
```

`docker-compose` refuses to start while `DB_PASSWORD` is empty, so the database can never come up with a default password. See [Configuration](#configuration) for every variable.

### 3. Start the Application

```bash
docker-compose up -d
```

The first start builds the image, which takes a few minutes. The database schema is created automatically.

### 4. Access the Application

Open your browser and navigate to:

```
http://localhost:3000
```

Use the `PORT` from your `.env` if you changed it. The application should load within a few seconds. If you see a loading screen, the services may still be initializing.

### 5. Verify Services

```bash
docker-compose ps
```

You should see:
- `familytree-web` (React frontend + Express backend), status `healthy`
- `familytree-db` (PostgreSQL database), status `healthy`

## Configuration

### Environment Variables

| Variable            | Default           | Description                                                                                                  |
| ------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------ |
| `DB_HOST`           | `postgres`        | Database host (the Compose service name)                                                                     |
| `DB_PORT`           | `5432`            | Port PostgreSQL listens on                                                                                   |
| `DB_NAME`           | `familytree`      | Database name                                                                                                |
| `DB_USER`           | `familytree_user` | Database user                                                                                                |
| `DB_PASSWORD`       | _required_        | Database password. Special characters are fine.                                                              |
| `NODE_ENV`          | `production`      | `production` or `development`                                                                                |
| `PORT`              | `3000`            | Port of the web app, inside the container and on `localhost`                                                 |
| `LOG_LEVEL`         | `info`            | `fatal`, `error`, `warn`, `info`, `debug`, `trace` or `silent`                                               |
| `ALLOWED_HOSTS`     | _(empty)_         | Extra host names the app answers to, comma separated. See [Privacy & security](#privacy--security).          |
| `REACT_APP_API_URL` | _(unset)_         | Where the browser finds the API. The default, `/api` on the same origin, is right for almost everyone. Compiled into the frontend: rebuild after changing it. |

### Docker Compose Services

The `docker-compose.yml` includes:

- **Web Service** (`web`, container `familytree-web`) - Express server that serves the REST API and the built React frontend on one port. It applies pending database migrations every time it starts.
- **Database Service** (`postgres`, container `familytree-db`) - PostgreSQL 17 database

### Volume Mounts

- Database data persists in the `postgres_data` volume
- Application code is mounted into the container only by the development stack (`docker-compose.dev.yml`)

### Port Mappings

| Service    | Port | Description                                                                            |
| ---------- | ---- | -------------------------------------------------------------------------------------- |
| Web App    | 3000 | Frontend and API, published on `127.0.0.1` only                                        |
| PostgreSQL | 5432 | Database (internal only; the development stack publishes it on `127.0.0.1`)            |

### Privacy & security

FamilyTree has no login: it is built to run on the computer you use it from.

- The web port is published on `127.0.0.1`, so other machines on your network cannot reach it, and the database is not published at all.
- The server only answers requests addressed to `localhost`, `127.0.0.1` or `[::1]` and refuses cross-site requests. This blocks DNS-rebinding attacks from other web pages. If you really need another host name (for example behind a reverse proxy that handles authentication and TLS), list it in `ALLOWED_HOSTS`.
- The web container runs as an unprivileged user with a read-only filesystem and no Linux capabilities.
- All input is validated strictly, and the API never returns stack traces or database details.

Do not expose the port to the internet or your LAN without putting authentication in front of it.

## Usage Guide

### Creating a Family

1. Click **"New Family"** on the homepage
2. Enter the family name and founding member information (the first name is required; untick **Living** to add death details)
3. Click **"Create"**. The new tree opens right away.

The homepage also lets you rename a family (pencil icon) or delete it (trash icon, with a confirmation).

### Adding Family Members

1. Open a family tree
2. Click the **"+"** button on a member card
3. Select the relationship type (parent, partner, child or sibling)
4. Fill in member details (name, birth date, etc.)
5. Click **"Add"**

A few things that help:

- If you only know the year of a birth or death, tick **Birth year only** (or **Death year only**) under the date and type just the year. Untick it to go back to the date picker. The year appears on the member's card, in the profile, in search results and in exports.
- The dialog also lets you switch to **Existing person** to link somebody who is already in the tree (for example two existing people who are partners). This is not offered for siblings; siblings share their parents, so link the existing person to a parent instead.
- When you add a child, the other parent defaults to the person's partner.
- Adding a sibling to someone with no parents on record creates an **Unknown** parent (drawn dashed) so that both stay connected. Edit it later to fill in who they are.
- The tree rejects what cannot be true: someone being their own ancestor, a third biological parent, or a parent partnered with their own child.

### Visualizing Relationships

- **Generation View** - See multiple generations at once, one row per generation. Partners stand side by side and children hang below their parents
- **Individual Profile** - Click any member to view their relationships: parents, partners, children, siblings, grandparents, aunts and uncles, cousins and more. From the profile you can edit or delete the member, and change or remove a relationship
- **Tree Navigation** - Use zoom and pan to explore large families, or the overview map in the corner
- **Filter by Generation** - Show only specific generations with the **Gen** buttons above the tree

### Searching for Members

1. Use the search bar at the top of the page
2. Type a member's name or other attributes (birth or death place, notes, a year). Accents and capital letters don't matter
3. Click on a result to navigate to that member's profile. The tree scrolls to their card

### Exporting Data

1. Open a family tree
2. Click **"Export"** in the menu
3. Choose your format:
   - **JSON** - Full data export for backup
   - **PDF** - Printable family tree diagram (drawn from the generations currently shown)
   - **GEDCOM** - Standard genealogy format for importing into other software

Import is not available yet. To restore a complete backup, use a database dump:

```bash
docker-compose exec postgres pg_dump -U familytree_user familytree > backup.sql
```

## Development

### Running in Development Mode

```bash
docker-compose -f docker-compose.dev.yml up
```

This runs with:
- Hot module reloading for React (the app is at `http://localhost:5173`)
- Nodemon for Express auto-restart (the API is on `http://localhost:3000/api`, or your `PORT`)
- Exposed database port for direct access (`localhost:5432`, with the user and password from `.env`)

The source tree is mounted into the container and its dependencies live in Docker volumes. After changing `package.json`, install inside the container: `docker-compose -f docker-compose.dev.yml exec web npm install`.

### Running Tests

```bash
docker-compose -f docker-compose.dev.yml exec web npm test
```

This runs the shared, server and client test suites. The server tests use a temporary schema in the development database and remove it afterwards, so your data is never touched. Other checks:

```bash
docker-compose -f docker-compose.dev.yml exec web npm run typecheck
docker-compose -f docker-compose.dev.yml exec web npm run lint
```

### Database Migrations

Pending migrations are applied automatically whenever the web container starts. To apply them by hand:

```bash
docker-compose exec web npm run migrate
```

To create a migration after changing `server/prisma/schema.prisma` (development stack):

```bash
docker-compose -f docker-compose.dev.yml exec web npm run migrate:dev -w server -- --name describe_the_change
```

### Viewing Logs

```bash
# All services
docker-compose logs -f

# Specific service
docker-compose logs -f web
docker-compose logs -f postgres
```

### Project Structure

```
client/    React app: pages, components, tree layout and PDF export
server/    Express API, Prisma schema and migrations
shared/    Types and validation schemas shared by both: the API contract
```

## API Documentation

The backend provides REST endpoints for all functionality:

### Base URL
```
http://localhost:3000/api
```

### Key Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/families` | List all families |
| POST | `/families` | Create a new family |
| GET | `/families/:id` | Get family details |
| POST | `/families/:id/members` | Add a family member |
| PUT | `/families/:id/members/:memberId` | Update a member |
| DELETE | `/families/:id/members/:memberId` | Delete a member |
| GET | `/families/:id/export` | Export family data (`?format=json` or `gedcom`) |

There are more: searching and filtering members, member profiles, linking existing members, editing a family. For complete API documentation, see [API.md](./API.md) or visit `/api/docs` when running.

## Troubleshooting

### Services won't start
```bash
# Check Docker daemon is running (if it is not: sudo systemctl start docker)
docker ps

# Rebuild images
docker-compose build --no-cache

# View detailed logs
docker-compose logs
```

If `docker-compose` stops with `Set DB_PASSWORD in .env`, fill in `DB_PASSWORD` as described in [Quick Start](#2-configure-environment-variables).

### Database connection errors
```bash
# Ensure database service is healthy
docker-compose ps postgres

# Check database credentials in .env
# Restart the database service
docker-compose restart postgres
```

`password authentication failed` usually means `DB_PASSWORD` was changed after the first start: PostgreSQL stores the password when the data volume is created. Either change it inside the database,

```bash
docker-compose exec postgres psql -U familytree_user -d familytree -c "ALTER USER familytree_user PASSWORD 'the-new-password'"
```

or, if you have nothing worth keeping, delete everything and start over with `docker-compose down -v`.

### Port 3000 already in use
```bash
# Either stop the conflicting service or change port in .env:
# Edit .env: PORT=3001

# Then restart (no rebuild needed: the frontend always talks to its own origin)
docker-compose down
docker-compose up -d
```

### Frontend blank or won't load
```bash
# Clear browser cache and hard refresh (Ctrl+Shift+R or Cmd+Shift+R)

# Check if backend is running
curl http://localhost:3000/api/health

# Restart the web service
docker-compose restart web
```

### "This host name is not allowed"
You reached the app under a name other than `localhost`, `127.0.0.1` or `[::1]`. Use one of those, or add the name to `ALLOWED_HOSTS` in `.env` (see [Privacy & security](#privacy--security)).

## Stopping the Application

```bash
# Stop services but keep data
docker-compose stop

# Stop and remove containers (data persists in volumes)
docker-compose down

# Remove everything including data volumes
docker-compose down -v
```

## Contributing

We welcome contributions! Please:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

Please ensure your code follows the project's style guidelines and includes appropriate tests. `npm run lint`, `npm run format:check`, `npm run typecheck` and `npm test` must pass; see [Running Tests](#running-tests).

## License

This project is licensed under the MIT License - see the [LICENSE](./LICENSE) file for details.

## Support & Issues

Found a bug or have a feature request? Please open an issue on [GitHub Issues](https://github.com/your-username/FamilyTree/issues).

For questions and discussions, feel free to reach out or check existing discussions.

## Roadmap

- [ ] Photo/media upload support for family members
- [ ] Advanced relationship types (godparents, aunts, uncles, etc.)
- [ ] Collaborative editing with multiple users
- [ ] Mobile app (React Native)
- [ ] Social sharing features
- [ ] Ancestry DNA integration

## Authors

- Aleksa - Initial work

---

**Happy tracing!** 🌳
