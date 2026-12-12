# FamilyTree Documentation

Welcome to the FamilyTree documentation! Here you'll find everything you need to use, develop, and contribute to the project.

## Quick Links

### For Users

- **[Getting Started](./GETTING_STARTED.md)** - Set up and run FamilyTree in minutes
- **[Full README](../README.md)** - Complete features, configuration, and troubleshooting
- **[API Reference](../API.md)** - REST API documentation for scripting

### For Developers

- **[Development Guide](./DEVELOPMENT.md)** - Set up development environment, run tests, contribute code
- **[Architecture](./ARCHITECTURE.md)** - How the application is structured and how components interact

## What is FamilyTree?

FamilyTree is a **modern, self-hosted web application** for creating, managing, and visualizing family trees. It's designed to run on your computer with:

- 🌳 Interactive family tree visualization
- 👥 Comprehensive member management
- 🔗 Flexible relationship tracking
- 🔍 Powerful search and filtering
- 📤 Multiple export formats
- 🐳 One-command Docker setup
- 🔒 Privacy-first (no cloud, no accounts, your data stays local)

## Documentation Structure

```
docs/
├── README.md                 # This file
├── GETTING_STARTED.md        # Quick start guide for new users
├── DEVELOPMENT.md            # Development setup and contribution guide
├── ARCHITECTURE.md           # Technical architecture overview
├── API.md                    # (at ../API.md) REST API reference
└── [contributing guides]     # (Future) PR guidelines, code style, etc.
```

## Getting Help

### I want to...

**Use FamilyTree**
→ Start with [Getting Started](./GETTING_STARTED.md)

**Understand how it works**
→ Read [Architecture](./ARCHITECTURE.md)

**Contribute code**
→ Follow [Development Guide](./DEVELOPMENT.md)

**Use the API**
→ See [API Reference](../API.md)

**Troubleshoot issues**
→ Check [README Troubleshooting](../README.md#troubleshooting)

**Report a bug or request a feature**
→ Open an issue on GitHub

## Key Concepts

### Family Tree

A hierarchical collection of people and their relationships. Each tree has:
- One **founding member** (the ancestor you start with)
- **Members** added over time
- **Relationships** connecting them (parent-child, partnerships, siblings)
- **Generations** automatically calculated from parent-child links

### Members

Represent individual people. Each can have:
- Name (first, last, maiden)
- Gender
- Birth and death dates (full date or year only)
- Birth and death places
- Notes and other metadata

### Relationships

Connect people. Three types:
- **Parent-Child** - Biological, adoptive, step, or foster
- **Partnership** - Married, partnered, divorced, or separated
- **Siblings** - Automatically derived from shared parents

### Privacy & Security

- **No cloud services** - Everything runs on your computer
- **No accounts** - No login required
- **Private by default** - Only accessible on `localhost`
- **Can be self-hosted** - Deploy behind your own authentication layer

## Project Statistics

- **Frontend**: React 19 + TypeScript + Tailwind CSS
- **Backend**: Node.js + Express + TypeScript
- **Database**: PostgreSQL 17 with Prisma ORM
- **Deployment**: Docker & Docker Compose

## Recent Changes

See [CHANGELOG](../CHANGELOG.md) (if available) for version history and updates.

## Contributing

We welcome contributions! Please see [Development Guide](./DEVELOPMENT.md#contributing) for:
- Setting up your development environment
- Code style and quality standards
- Testing requirements
- PR submission process

## License

FamilyTree is licensed under the **MIT License**. See [LICENSE](../LICENSE) for details.

## Questions?

- 📖 Check the documentation
- 🐛 Search existing GitHub issues
- 💬 Open a new issue for bugs or feature requests
- 🤝 Submit a PR with your improvements

---

**Happy tracing!** 🌳

**Last updated**: December 2026
