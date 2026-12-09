# FamilyTree

A modern, dockerized web application for creating, managing, and visualizing family trees. Build comprehensive genealogical records with an intuitive interface and powerful relationship tracking.

## Features

- 🌳 **Family Tree Visualization** - Interactive diagrams displaying family relationships and hierarchies
- 👥 **Member Management** - Add, edit, and delete family members with detailed information
- 🔗 **Relationship Tracking** - Track marriages, children, siblings, parents, and extended family connections
- 🔍 **Search & Filtering** - Quickly find family members by name, generation, or other attributes
- 📤 **Data Export** - Export your family tree to multiple formats for sharing and backup
- 🐳 **Fully Dockerized** - Single command setup with Docker Compose

## Tech Stack

| Component | Technology |
|-----------|-----------|
| **Frontend** | React (TypeScript/JavaScript) |
| **Backend** | Node.js with Express |
| **Database** | PostgreSQL |
| **Containerization** | Docker & Docker Compose |

## Prerequisites

- **Docker** (version 20.10 or higher)
- **Docker Compose** (version 1.29 or higher)
- At least 2GB of available RAM

## Quick Start

### 1. Clone the Repository

```bash
git clone <your-repo-url>
cd FamilyTree
```

### 2. Configure Environment Variables

Create a `.env` file in the project root (or copy from `.env.example`):

```env
# Database
DB_HOST=postgres
DB_PORT=5432
DB_NAME=familytree
DB_USER=familytree_user
DB_PASSWORD=your_secure_password_here

# Server
NODE_ENV=production
PORT=3000
REACT_APP_API_URL=http://localhost:3000/api

# Optional
LOG_LEVEL=info
```

### 3. Start the Application

```bash
docker-compose up -d
```

### 4. Access the Application

Open your browser and navigate to:

```
http://localhost:3000
```

The application should load within a few seconds. If you see a loading screen, the services may still be initializing.

### 5. Verify Services

```bash
docker-compose ps
```

You should see:
- `familytree-web` (React frontend + Express backend)
- `familytree-db` (PostgreSQL database)

## Configuration

### Docker Compose Services

The `docker-compose.yml` includes:

- **Web Service** - Express server and React frontend on port 3000
- **Database Service** - PostgreSQL database on port 5432

### Volume Mounts

- Database data persists in the `postgres_data` volume
- Application code is mounted for development (if using volumes)

### Port Mappings

| Service | Port | Description |
|---------|------|-------------|
| Web App | 3000 | Frontend and API |
| PostgreSQL | 5432 | Database (internal only) |

## Usage Guide

### Creating a Family

1. Click **"New Family"** on the homepage
2. Enter the family name and founding member information
3. Click **"Create"**

### Adding Family Members

1. Open a family tree
2. Click the **"+"** button on a member card
3. Select the relationship type (child, spouse, sibling, etc.)
4. Fill in member details (name, birth date, etc.)
5. Click **"Save"**

### Visualizing Relationships

- **Generation View** - See multiple generations at once
- **Individual Profile** - Click any member to view their relationships
- **Tree Navigation** - Use zoom and pan to explore large families
- **Filter by Generation** - Show only specific generations

### Searching for Members

1. Use the search bar at the top of the page
2. Type a member's name or other attributes
3. Click on a result to navigate to that member's profile

### Exporting Data

1. Open a family tree
2. Click **"Export"** in the menu
3. Choose your format:
   - **JSON** - Full data export for backup
   - **PDF** - Printable family tree diagram
   - **GEDCOM** - Standard genealogy format for importing into other software

## Development

### Running in Development Mode

```bash
docker-compose -f docker-compose.dev.yml up
```

This runs with:
- Hot module reloading for React
- Nodemon for Express auto-restart
- Exposed database port for direct access

### Running Tests

```bash
docker-compose exec web npm test
```

### Database Migrations

```bash
docker-compose exec web npm run migrate
```

### Viewing Logs

```bash
# All services
docker-compose logs -f

# Specific service
docker-compose logs -f web
docker-compose logs -f postgres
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
| GET | `/families/:id/export` | Export family data |

For complete API documentation, see [API.md](./API.md) or visit `/api/docs` when running.

## Troubleshooting

### Services won't start
```bash
# Check Docker daemon is running
docker ps

# Rebuild images
docker-compose build --no-cache

# View detailed logs
docker-compose logs
```

### Database connection errors
```bash
# Ensure database service is healthy
docker-compose ps postgres

# Check database credentials in .env match docker-compose.yml
# Restart the database service
docker-compose restart postgres
```

### Port 3000 already in use
```bash
# Either stop the conflicting service or change port in .env:
# Edit .env: PORT=3001

# Then rebuild and restart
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

Please ensure your code follows the project's style guidelines and includes appropriate tests.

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

- Your Name/Team - Initial work

---

**Happy tracing!** 🌳
