# Development Guide

This guide covers setting up a development environment, running tests, and understanding the project structure.

## Table of Contents

- [Development Environment](#development-environment)
- [Project Structure](#project-structure)
- [Running Tests](#running-tests)
- [Code Quality](#code-quality)
- [Database Development](#database-development)
- [Frontend Development](#frontend-development)
- [Backend Development](#backend-development)
- [Debugging](#debugging)
- [Contributing](#contributing)

## Development Environment

### Prerequisites

- Node.js 22.22.0 or higher
- Docker and Docker Compose (for the development stack)
- Git

### Setup

1. **Clone the repository:**
   ```bash
   git clone https://github.com/yourusername/FamilyTree.git
   cd FamilyTree
   ```

2. **Configure environment variables:**
   ```bash
   cp .env.example .env
   # Set DB_PASSWORD to a random value
   ```

3. **Start development services:**
   ```bash
   docker-compose -f docker-compose.dev.yml up
   ```

   This provides:
   - **Frontend (Vite)** - `http://localhost:5173` with hot module reloading
   - **Backend API** - `http://localhost:3000/api` with Nodemon auto-restart
   - **Database** - `localhost:5432` with exposed port for direct access

4. **Install dependencies (if needed):**
   ```bash
   docker-compose -f docker-compose.dev.yml exec web npm install
   ```

## Project Structure

```
familytree/
├── client/              # React frontend application
│   ├── src/
│   │   ├── components/  # Reusable React components
│   │   ├── pages/       # Page-level components
│   │   ├── hooks/       # Custom React hooks
│   │   ├── styles/      # Tailwind CSS and styling
│   │   └── utils/       # Utility functions
│   ├── vite.config.ts   # Vite configuration
│   └── package.json
│
├── server/              # Express backend application
│   ├── src/
│   │   ├── routes/      # API route handlers
│   │   ├── middleware/  # Express middleware
│   │   ├── services/    # Business logic
│   │   ├── utils/       # Utility functions
│   │   └── index.ts     # Server entry point
│   ├── prisma/
│   │   ├── schema.prisma # Database schema
│   │   └── migrations/   # Database migrations
│   └── package.json
│
├── shared/              # Shared code (types, validation)
│   ├── src/
│   │   ├── types/       # TypeScript type definitions
│   │   ├── schemas/     # Validation schemas (Zod)
│   │   └── utils/       # Shared utilities
│   └── package.json
│
├── docs/                # Documentation
├── docker-compose.yml   # Production compose file
├── docker-compose.dev.yml # Development compose file
├── Dockerfile           # Docker image definition
└── package.json         # Monorepo configuration
```

## Running Tests

### All Tests

```bash
docker-compose -f docker-compose.dev.yml exec web npm test
```

This runs tests for all workspaces (shared, server, client).

### Specific Workspace

```bash
# Server tests only
docker-compose -f docker-compose.dev.yml exec web npm test -w server

# Client tests only
docker-compose -f docker-compose.dev.yml exec web npm test -w client

# Shared tests only
docker-compose -f docker-compose.dev.yml exec web npm test -w shared
```

### Watch Mode

```bash
docker-compose -f docker-compose.dev.yml exec web npm test -- --watch
```

### Test Coverage

```bash
docker-compose -f docker-compose.dev.yml exec web npm test -- --coverage
```

## Code Quality

### Type Checking

```bash
docker-compose -f docker-compose.dev.yml exec web npm run typecheck
```

Runs TypeScript compiler on all workspaces without emitting files.

### Linting

```bash
docker-compose -f docker-compose.dev.yml exec web npm run lint
```

Uses ESLint to check code style and patterns.

### Code Formatting

```bash
# Check formatting
docker-compose -f docker-compose.dev.yml exec web npm run format:check

# Auto-format code
docker-compose -f docker-compose.dev.yml exec web npm run format
```

Uses Prettier for consistent code style.

### Complete Quality Check

Before committing, run all checks:

```bash
docker-compose -f docker-compose.dev.yml exec web npm run typecheck
docker-compose -f docker-compose.dev.yml exec web npm run lint
docker-compose -f docker-compose.dev.yml exec web npm run format:check
docker-compose -f docker-compose.dev.yml exec web npm test
```

## Database Development

### Prisma Studio

Interactively browse and edit database:

```bash
docker-compose -f docker-compose.dev.yml exec web npm run studio
```

Opens `http://localhost:5555`

### Create a Migration

After changing `server/prisma/schema.prisma`:

```bash
docker-compose -f docker-compose.dev.yml exec web npm run migrate:dev -w server -- --name describe_your_change
```

Replace `describe_your_change` with a brief description (e.g., `add_notes_field`).

### Reset Database

Useful during development to start fresh:

```bash
docker-compose -f docker-compose.dev.yml exec web npm run migrate:reset -w server
```

⚠️ **This deletes all data!**

### View Migration Status

```bash
docker-compose -f docker-compose.dev.yml exec web npm run migrate:status -w server
```

### Direct Database Access

```bash
docker-compose -f docker-compose.dev.yml exec postgres psql -U familytree_user -d familytree
```

## Frontend Development

### Key Files

- `client/src/pages/` - Page components
- `client/src/components/` - Reusable components
- `client/src/hooks/` - Custom React hooks
- `client/tailwind.config.js` - Tailwind CSS configuration
- `client/src/styles/` - Global styles

### Hot Reloading

The development server uses Vite for instant updates when you save files. Open `http://localhost:5173`.

### Building

```bash
docker-compose -f docker-compose.dev.yml exec web npm run build -w client
```

### Common Tasks

**Add a new component:**
```
client/src/components/MyComponent.tsx
```

**Add a new page:**
```
client/src/pages/MyPage.tsx
```
Then add routing in the main app file.

**Update Tailwind classes:**
Tailwind is configured to scan component files. Changes take effect automatically.

## Backend Development

### Key Files

- `server/src/routes/` - API endpoints
- `server/src/middleware/` - Custom middleware
- `server/src/services/` - Business logic
- `server/prisma/schema.prisma` - Database schema
- `server/src/index.ts` - Server entry point

### Hot Reloading

The development server uses Nodemon to restart the Express server when you save files.

### API Development

1. **Define types** in `shared/src/types/` or update `shared/src/schemas/`
2. **Add database schema** in `server/prisma/schema.prisma`
3. **Create migration** with `npm run migrate:dev`
4. **Write endpoint** in `server/src/routes/`
5. **Write tests** in `server/src/__tests__/`

### Interactive API Docs

When running, visit `http://localhost:3000/api/docs` for Swagger UI.

Also available as OpenAPI JSON: `http://localhost:3000/api/openapi.json`

### Environment Variables in Development

The `.env` file is shared with the container. Changes take effect on next restart.

For temporary changes without editing `.env`, use:

```bash
docker-compose -f docker-compose.dev.yml exec -e LOG_LEVEL=debug web npm start -w server
```

## Debugging

### View Logs

```bash
# All services
docker-compose -f docker-compose.dev.yml logs -f

# Specific service
docker-compose -f docker-compose.dev.yml logs -f web
docker-compose -f docker-compose.dev.yml logs -f postgres
```

### Browser DevTools

- **Frontend** (Vite) - Standard React DevTools and browser DevTools
- **Network** - Inspect API calls to `localhost:3000/api`

### Server Debugging

Print debug logs with `LOG_LEVEL=debug` in `.env`:

```env
LOG_LEVEL=debug
```

Then restart:

```bash
docker-compose -f docker-compose.dev.yml down
docker-compose -f docker-compose.dev.yml up
```

### Database Debugging

Connect directly to PostgreSQL:

```bash
docker-compose -f docker-compose.dev.yml exec postgres psql -U familytree_user -d familytree
```

Useful commands:
```sql
\dt                     -- List tables
\d members              -- Describe members table
SELECT * FROM members LIMIT 5;  -- View data
```

## Contributing

### Before Submitting a PR

1. **Create a feature branch:**
   ```bash
   git checkout -b feature/your-feature-name
   ```

2. **Make your changes** and test thoroughly:
   ```bash
   docker-compose -f docker-compose.dev.yml exec web npm run typecheck
   docker-compose -f docker-compose.dev.yml exec web npm run lint
   docker-compose -f docker-compose.dev.yml exec web npm run format
   docker-compose -f docker-compose.dev.yml exec web npm test
   ```

3. **Commit with clear messages:**
   ```bash
   git commit -m "Add feature: brief description"
   ```

4. **Push and open a PR:**
   ```bash
   git push origin feature/your-feature-name
   ```

### Code Style

- **TypeScript** - Strict mode enabled
- **ESLint** - Configuration in `eslint.config.js`
- **Prettier** - Configuration in `.prettierrc.json`
- **Naming** - Descriptive, camelCase for variables, PascalCase for components/classes

### Commit Message Format

```
feat: Add new feature
fix: Fix a bug
docs: Update documentation
refactor: Refactor without changing behavior
test: Add or update tests
chore: Maintenance tasks
```

### PR Guidelines

- Describe what your PR does
- Reference any related issues
- Ensure all checks pass (lint, tests, type checking)
- Keep PRs focused on one feature or fix
- Add tests for new functionality

## Useful Commands Reference

```bash
# Development
docker-compose -f docker-compose.dev.yml up      # Start dev environment
docker-compose -f docker-compose.dev.yml down    # Stop services
docker-compose -f docker-compose.dev.yml exec web bash  # Shell access

# Testing
npm test                # Run all tests
npm run typecheck       # Type checking
npm run lint            # Lint code
npm run format          # Format code

# Database
npm run migrate:dev -w server -- --name <name>   # Create migration
npm run migrate:reset -w server                  # Reset database
npm run studio -w server                         # Prisma Studio

# Building
npm run build           # Build both client and server
npm run build -w client # Build frontend only
npm run build -w server # Build backend only
```

Happy coding! 🚀
