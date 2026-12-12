# Architecture Overview

This document describes the technical architecture of FamilyTree, including system design, component structure, data flow, and technology choices.

## Table of Contents

- [System Architecture](#system-architecture)
- [Technology Stack](#technology-stack)
- [Data Model](#data-model)
- [Frontend Architecture](#frontend-architecture)
- [Backend Architecture](#backend-architecture)
- [Database Schema](#database-schema)
- [API Design](#api-design)
- [Security Architecture](#security-architecture)
- [Deployment](#deployment)

## System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        User's Browser                        │
│  ┌────────────────────────────────────────────────────────┐  │
│  │                   React Application                     │  │
│  │  (Vite, TypeScript, Tailwind CSS, React Flow)         │  │
│  └───────────────────┬────────────────────────────────────┘  │
└─────────────────────┼──────────────────────────────────────┘
                      │ HTTP/REST
                      │
┌─────────────────────▼──────────────────────────────────────┐
│                   Docker Container                          │
│  ┌────────────────────────────────────────────────────────┐  │
│  │               Express.js Backend                       │  │
│  │  ┌──────────────────────────────────────────────────┐  │  │
│  │  │  Routes → Services → Validation → Prisma ORM   │  │  │
│  │  └──────────────────────────────────────────────────┘  │  │
│  └───────────────────┬────────────────────────────────────┘  │
│                      │ SQL
│  ┌───────────────────▼────────────────────────────────────┐  │
│  │           PostgreSQL 17 Database                       │  │
│  │  ┌──────────────────────────────────────────────────┐  │  │
│  │  │  Families | Members | Relationships             │  │  │
│  │  └──────────────────────────────────────────────────┘  │  │
│  └────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

**Key Design Principles:**
- **Monolithic deployment** - Frontend and backend in one container
- **Stateless API** - Each request is independent
- **Single database** - Shared persistent storage
- **Local-first** - Runs on user's machine, no external dependencies
- **Privacy-focused** - No external services or data transmission

## Technology Stack

### Frontend
- **React 19** - UI framework with hooks
- **TypeScript** - Type safety
- **Vite** - Build tool and dev server
- **Tailwind CSS** - Utility-first styling
- **React Flow** - Interactive tree visualization
- **React Query** (or similar) - Data fetching and caching

### Backend
- **Node.js** (22.22+) - Runtime
- **Express 5** - Web framework
- **TypeScript** - Type safety
- **Prisma 7** - ORM and migrations

### Database
- **PostgreSQL 17** - Relational database
- **Prisma Migrations** - Version control for schema

### Infrastructure
- **Docker** - Containerization
- **Docker Compose** - Local orchestration
- **Healthchecks** - Liveness probes

### Development Tools
- **ESLint** - Code linting
- **Prettier** - Code formatting
- **Vitest/Jest** - Testing framework
- **Nodemon** - Auto-restart during development

## Data Model

### Core Entities

**Member**
```typescript
{
  id: UUID
  familyId: UUID
  firstName: string (required, 1-100)
  lastName?: string (≤100)
  maidenName?: string (≤100)
  gender: "MALE" | "FEMALE" | "OTHER" | "UNKNOWN" (default)
  birthDate?: Date
  birthYear?: number (1000-9999)
  birthPlace?: string (≤200)
  deathDate?: Date
  deathYear?: number (1000-9999)
  deathPlace?: string (≤200)
  isLiving: boolean (default true)
  notes?: string (≤5000)
  isFounder: boolean (read-only)
  isPlaceholder: boolean (read-only)
  generation: number (computed)
  createdAt: timestamp
  updatedAt: timestamp
}
```

**Relationship**
```typescript
// Parent-Child
{
  type: "PARENT_CHILD"
  fromId: UUID (parent)
  toId: UUID (child)
  parentalType: "BIOLOGICAL" | "ADOPTIVE" | "STEP" | "FOSTER" (default)
}

// Partnership
{
  type: "PARTNERSHIP"
  memberAId: UUID
  memberBId: UUID (stored: memberAId < memberBId)
  partnerStatus: "MARRIED" | "PARTNERED" | "DIVORCED" | "SEPARATED"
  startDate?: Date
  endDate?: Date
}
```

**Family**
```typescript
{
  id: UUID
  name: string
  description?: string
  memberCount: number (computed)
  generationCount: number (computed)
  members: Member[]
  relationships: Relationship[]
  createdAt: timestamp
  updatedAt: timestamp
}
```

### Derived Concepts

**Generation**
- Computed automatically from parent-child relationships
- Root ancestors have generation 1
- Parents are one level up, children one level down
- Partners share the same generation

**Siblings**
- Derived from shared biological/adoptive parents
- Half-siblings share only one parent
- Not created from step/foster relationships

**Extended Family**
- Grandparents/grandchildren, aunts/uncles, cousins, etc.
- All derived from primary relationships

## Frontend Architecture

### Directory Structure
```
client/
├── src/
│   ├── pages/           # Page components (Home, FamilyTree, Profile)
│   ├── components/      # Reusable components
│   │   ├── TreeView/    # Interactive tree visualization
│   │   ├── MemberCard/  # Member display and interactions
│   │   ├── Dialogs/     # Forms for adding/editing
│   │   └── ...
│   ├── hooks/           # Custom React hooks
│   │   ├── useFamilies/ # Fetch and manage families
│   │   ├── useMembers/  # Member data operations
│   │   └── ...
│   ├── services/        # API client layer
│   │   └── api.ts       # HTTP requests
│   ├── utils/           # Helper functions
│   ├── styles/          # Global styles
│   ├── App.tsx          # Root component
│   └── main.tsx         # Entry point
├── vite.config.ts       # Vite configuration
└── tailwind.config.js   # Tailwind configuration
```

### Key Components

**TreeView**
- Renders interactive family tree using React Flow
- Handles pan, zoom, and node interactions
- Displays members in generations

**MemberCard**
- Shows individual member information
- Handles quick actions (edit, delete, add relation)

**ProfileView**
- Full member details
- Lists all relatives with relationship type
- Allows editing relationships

**ExportDialog**
- Exports to JSON, GEDCOM, or PDF
- PDF generated client-side with HTML/CSS

### Data Flow

```
React Component
    ↓
useQuery/useMutation (React Query)
    ↓
API Service (api.ts)
    ↓
HTTP Request to /api/*
    ↓
Express Backend
    ↓
Database
```

## Backend Architecture

### Directory Structure
```
server/
├── src/
│   ├── routes/          # API endpoint handlers
│   │   ├── families.ts
│   │   ├── members.ts
│   │   ├── relationships.ts
│   │   ├── export.ts
│   │   └── health.ts
│   ├── middleware/      # Express middleware
│   │   ├── auth.ts      # Host/origin validation
│   │   ├── errors.ts    # Error handling
│   │   └── validation.ts # Request validation
│   ├── services/        # Business logic
│   │   ├── familyService.ts
│   │   ├── memberService.ts
│   │   ├── relationshipService.ts
│   │   └── exportService.ts
│   ├── utils/           # Helpers
│   │   ├── errors.ts    # Error classes
│   │   ├── validators.ts # Input validation
│   │   └── ...
│   ├── types.ts         # Shared TypeScript types
│   ├── index.ts         # Server entry point
│   └── __tests__/       # Test files
├── prisma/
│   ├── schema.prisma    # Database schema
│   └── migrations/      # Migration files
└── package.json
```

### Request Processing Pipeline

```
Request
  ↓
Host/Origin Validation Middleware
  ↓
JSON Parsing Middleware
  ↓
Route Handler
  ↓
Input Validation (Zod)
  ↓
Service Layer (Business Logic)
  ↓
Prisma ORM
  ↓
Database
  ↓
Response
```

### Service Layer Pattern

Each domain has a service with business logic:

```typescript
// familyService.ts
export class FamilyService {
  async createFamily(data: CreateFamilyInput) {
    // Validate
    // Create family with prisma
    // Return result
  }
  
  async getFamilyWithMembers(familyId: UUID) {
    // Fetch and compute generation
    // Return enriched data
  }
}
```

### Error Handling

Structured error responses:
```json
{
  "error": {
    "code": "VALIDATION_ERROR | BAD_REQUEST | NOT_FOUND | CONFLICT",
    "message": "Human-readable message",
    "details": [{ "path": "fieldName", "message": "..." }]
  }
}
```

## Database Schema

### Primary Tables

**families**
```sql
CREATE TABLE families (
  id UUID PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  createdAt TIMESTAMP,
  updatedAt TIMESTAMP
);
```

**members**
```sql
CREATE TABLE members (
  id UUID PRIMARY KEY,
  familyId UUID REFERENCES families,
  firstName VARCHAR(100) NOT NULL,
  lastName VARCHAR(100),
  maidenName VARCHAR(100),
  gender ENUM('MALE', 'FEMALE', 'OTHER', 'UNKNOWN'),
  birthDate DATE,
  birthYear INTEGER,
  birthPlace VARCHAR(200),
  deathDate DATE,
  deathYear INTEGER,
  deathPlace VARCHAR(200),
  isLiving BOOLEAN,
  notes TEXT,
  isFounder BOOLEAN,
  isPlaceholder BOOLEAN,
  createdAt TIMESTAMP,
  updatedAt TIMESTAMP
);
```

**relationships**
```sql
CREATE TABLE relationships (
  id UUID PRIMARY KEY,
  familyId UUID REFERENCES families,
  type ENUM('PARENT_CHILD', 'PARTNERSHIP'),
  fromId UUID REFERENCES members,
  toId UUID REFERENCES members,
  parentalType ENUM('BIOLOGICAL', 'ADOPTIVE', 'STEP', 'FOSTER'),
  partnerStatus ENUM('MARRIED', 'PARTNERED', 'DIVORCED', 'SEPARATED'),
  startDate DATE,
  endDate DATE
);
```

### Constraints

- **Uniqueness**: Relationships are unique (no duplicates)
- **Foreign Keys**: All references enforce referential integrity
- **Check Constraints**: Business rules (death after birth, etc.)

### Indexes

Optimized for common queries:
- Family ID on members and relationships
- Member ID lookups
- Generation computations

## API Design

### RESTful Principles

- **Resources**: `/families`, `/families/:id/members`, etc.
- **Methods**: GET (read), POST (create), PUT (update), DELETE (delete)
- **Status Codes**: 200, 201, 204, 400, 404, 409, 500
- **Representations**: JSON for all responses

### Endpoint Structure

```
GET    /api/families              # List
POST   /api/families              # Create

GET    /api/families/:id          # Get one
PUT    /api/families/:id          # Update
DELETE /api/families/:id          # Delete

POST   /api/families/:id/members  # Create
GET    /api/families/:id/members  # List/search
PUT    /api/families/:id/members/:memberId  # Update
DELETE /api/families/:id/members/:memberId  # Delete

POST   /api/families/:id/relationships     # Create link
PUT    /api/families/:id/relationships/:relationshipId
DELETE /api/families/:id/relationships/:relationshipId

GET    /api/families/:id/export?format=json|gedcom
GET    /api/health
```

### Input Validation

All inputs validated with **Zod** schemas:
- Type validation
- Length constraints
- Format validation (dates, emails, etc.)
- Custom business logic validation

## Security Architecture

### Defense in Depth

1. **Network Level**
   - Binds to `127.0.0.1` (localhost only)
   - No TLS (single-machine assumption)

2. **Application Level**
   - Host header validation (no DNS rebinding)
   - Origin header validation (no CSRF)
   - Request size limits (256 KB)

3. **Input Level**
   - Strict validation (unknown fields rejected)
   - Parameterized queries (no SQL injection)
   - Type checking (TypeScript + Zod)

4. **Output Level**
   - No stack traces in responses
   - No database details leaked
   - Security headers (CSP, X-Frame-Options, etc.)

### Data Protection

- **At Rest**: PostgreSQL handles encryption (optional)
- **In Transit**: Local (127.0.0.1), no network
- **In Memory**: Standard Node.js heap management

## Deployment

### Docker Layers

**Dockerfile** builds:
1. Node base image
2. Install dependencies
3. Build frontend and backend
4. Copy built assets
5. Run as non-root user
6. Read-only filesystem except /tmp

### Docker Compose Files

**docker-compose.yml** (Production)
- One service: Express + React in single container
- One database: PostgreSQL with persistent volume
- Health checks for orchestration

**docker-compose.dev.yml** (Development)
- Mounts source code for hot reload
- Exposes database port for direct access
- Uses volume for node_modules caching

### Environment Configuration

```env
# Database
DB_HOST=postgres              # Service name in Compose
DB_PORT=5432
DB_NAME=familytree
DB_USER=familytree_user
DB_PASSWORD=required

# Server
NODE_ENV=production|development
PORT=3000

# Logging
LOG_LEVEL=fatal|error|warn|info|debug|trace|silent

# Optional
ALLOWED_HOSTS=                # Extra hostnames
REACT_APP_API_URL=/api        # Frontend API location
```

## Performance Considerations

### Frontend
- **Code Splitting** - Routes loaded on demand
- **Image Optimization** - Lazy loading, responsive sizes
- **State Management** - React Query caching to minimize requests
- **Tree Rendering** - React Flow handles thousands of nodes

### Backend
- **Connection Pooling** - Prisma manages PostgreSQL connections
- **Query Optimization** - Indexes on foreign keys and generation
- **Response Caching** - Computed generation cached with family
- **Validation** - Early rejection of invalid requests

### Database
- **Indexes** - On familyId, memberIds, relationships
- **Constraints** - Database-level validation
- **Transactions** - Atomic operations for consistency

## Scalability Limitations

This architecture is designed for **single-user, local deployment**:
- No horizontal scaling
- Single database instance
- In-process computation
- No caching layer (Redis, CDN)

For multi-user deployment, consider:
- Load balancing
- Database replication
- Authentication layer
- Reverse proxy (Nginx, etc.)

---

For more details, see:
- [API Reference](../API.md)
- [Development Guide](./DEVELOPMENT.md)
- [Frontend Code](../client/src)
- [Backend Code](../server/src)
