# Getting Started with FamilyTree

Welcome to FamilyTree! This guide will help you get up and running quickly.

## Table of Contents

- [What is FamilyTree?](#what-is-familytree)
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [First Steps](#first-steps)
- [Next Steps](#next-steps)

## What is FamilyTree?

FamilyTree is a modern, self-hosted web application for creating, managing, and visualizing family trees. It runs entirely on your computer with no cloud services, accounts, or data leaving your machine.

**Key Features:**
- 🌳 Interactive family tree visualization
- 👥 Comprehensive member management
- 🔗 Flexible relationship tracking
- 🔍 Powerful search and filtering
- 📤 Multiple export formats (JSON, GEDCOM, PDF)
- 🐳 One-command Docker setup
- 🔒 Privacy-first design

## Prerequisites

Before you begin, ensure you have:

- **Docker** (version 20.10 or higher) - [Install Docker](https://docs.docker.com/get-docker/)
- **Docker Compose** v2 (version 2.20 or higher) - Usually included with Docker Desktop
- **At least 2GB** of available RAM
- A modern web browser (Chrome, Firefox, Safari, or Edge)

Verify your installation:

```bash
docker --version    # Should show version 20.10 or higher
docker-compose --version  # Should show version 2.20 or higher
```

## Installation

### Step 1: Clone the Repository

```bash
git clone https://github.com/yourusername/FamilyTree.git
cd FamilyTree
```

### Step 2: Configure Environment Variables

```bash
cp .env.example .env
```

Edit `.env` and set a secure database password:

```bash
# Generate a random password
openssl rand -hex 24 > /dev/null && openssl rand -hex 24

# Then copy the output into DB_PASSWORD
```

Your `.env` should look like:

```env
# Database
DB_HOST=postgres
DB_PORT=5432
DB_NAME=familytree
DB_USER=familytree_user
DB_PASSWORD=your-generated-hex-string-here

# Server
NODE_ENV=production
PORT=3000

# Optional
LOG_LEVEL=info
```

### Step 3: Start the Application

```bash
docker-compose up -d
```

This will:
1. Build the Docker image (first run only, takes a few minutes)
2. Start the web service and database
3. Apply database schema automatically
4. Be accessible at `http://localhost:3000`

### Step 4: Verify Everything is Running

```bash
docker-compose ps
```

You should see:
- `familytree-web` with status `healthy` ✓
- `familytree-db` with status `healthy` ✓

If services are not healthy, check the logs:

```bash
docker-compose logs -f
```

## First Steps

### 1. Create Your First Family

1. Open `http://localhost:3000` in your browser
2. Click **"New Family"** on the homepage
3. Enter:
   - Family name (e.g., "The Smiths")
   - Founding member's first name (required)
   - Additional details (last name, birth date, etc.)
4. Click **"Create"**

### 2. Add Family Members

From the family tree view:

1. Click the **"+"** button on a member's card
2. Select the relationship type:
   - **Child** - Add children of this person
   - **Parent** - Add parents
   - **Partner** - Add spouse or partner
   - **Sibling** - Add siblings
3. Fill in the new member's details
4. Click **"Add"**

**Pro Tips:**
- Use "Year only" if you don't know exact birth/death dates
- Link "Existing person" to connect people already in your tree
- When adding children, the partner defaults to their existing spouse

### 3. Explore the Tree

- **Pan & Zoom** - Drag to move, scroll to zoom
- **Overview Map** - Use the corner map to navigate large trees
- **Filter by Generation** - Use "Gen" buttons above the tree
- **Member Profile** - Click any card to see all their relationships
- **Search** - Use the search bar to find members by name, place, or year

### 4. Export Your Data

From the family tree menu:

1. Click **"Export"**
2. Choose your format:
   - **JSON** - Full backup for later import
   - **GEDCOM** - For other genealogy software
   - **PDF** - Printable tree diagram

## Next Steps

### Learn More

- **[Full Documentation](../README.md)** - Complete features and usage guide
- **[API Reference](../API.md)** - For scripting and automation
- **[Development Guide](./DEVELOPMENT.md)** - For contributing and customizing

### Common Tasks

**Back up your data:**
```bash
docker-compose exec postgres pg_dump -U familytree_user familytree > backup.sql
```

**Change the port:**
Edit `.env`, set `PORT=3001`, then run:
```bash
docker-compose down
docker-compose up -d
```

**Stop the application:**
```bash
docker-compose stop
```

**Delete everything (including data):**
```bash
docker-compose down -v
```

### Troubleshooting

**Services won't start?**
- Check Docker is running: `docker ps`
- Review logs: `docker-compose logs`
- Ensure `DB_PASSWORD` is set in `.env`

**Can't connect on localhost?**
- Try `127.0.0.1` or `http://[::1]:3000` (IPv6)
- Check the port with `netstat -tln | grep 3000`

**Database errors?**
- Restart: `docker-compose restart postgres`
- Check credentials in `.env`

## Questions or Issues?

- Check [Troubleshooting in README](../README.md#troubleshooting)
- Review [API Documentation](../API.md)
- Open an issue on GitHub

Happy tracing! 🌳
