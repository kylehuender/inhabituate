# Habit Tracker

## Overview

A grade-based habit tracking application that helps users build lasting habits by monitoring daily, weekly, and monthly habits with a performance grading system. Users can track habits across three timeframes (365 days, 52 weeks, 12 months) and receive letter grades (A+ through F) based on completion percentages. The application features a comprehensive dashboard showing overall habit performance, individual habit grades, and category organization.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Routing**: Wouter for lightweight client-side routing
- **State Management**: TanStack React Query for server state management and caching
- **UI Components**: shadcn/ui component library built on Radix UI primitives
- **Styling**: Tailwind CSS with CSS variables for theming (light/dark mode support)
- **Build Tool**: Vite for development and production builds

### Backend Architecture
- **Runtime**: Node.js with Express.js
- **Language**: TypeScript with ESM modules
- **API Pattern**: RESTful API endpoints under `/api/*` prefix
- **Authentication**: Replit Auth integration using OpenID Connect with Passport.js
- **Session Management**: PostgreSQL-backed sessions via connect-pg-simple

### Data Storage
- **Database**: PostgreSQL
- **ORM**: Drizzle ORM with drizzle-zod for schema validation
- **Schema Location**: `shared/schema.ts` contains all database table definitions
- **Key Tables**:
  - `users` - User accounts (managed by Replit Auth)
  - `sessions` - Session storage for authentication
  - `habits` - User habits with type (daily/weekly/monthly), emoji, and category
  - `categories` - User-defined habit categories with colors
  - `habit_completions` - Completion records linking habits to dates

### Project Structure
```
├── client/src/          # React frontend
│   ├── components/      # Reusable UI components
│   ├── pages/           # Route page components
│   ├── hooks/           # Custom React hooks
│   └── lib/             # Utility functions
├── server/              # Express backend
│   ├── routes.ts        # API route definitions
│   ├── storage.ts       # Database access layer
│   └── replit_integrations/auth/  # Authentication module
├── shared/              # Shared types and schemas
│   ├── schema.ts        # Drizzle database schema
│   └── models/          # TypeScript model definitions
└── migrations/          # Database migrations
```

### Key Design Patterns
- **Grading System**: Percentage-to-grade conversion (97%+ = A+, down to <60% = F)
- **Habit Types**: Enum-based categorization (daily, weekly, monthly)
- **Completion Tracking**: Date-based completion records for flexible querying
- **Component Composition**: shadcn/ui pattern with form dialogs and reusable grade displays

## External Dependencies

### Database
- **PostgreSQL**: Primary data store, connection via `DATABASE_URL` environment variable
- **Drizzle Kit**: Database migration and schema push tooling

### Authentication
- **Replit Auth**: OpenID Connect-based authentication
- **Required Environment Variables**:
  - `DATABASE_URL` - PostgreSQL connection string
  - `SESSION_SECRET` - Session encryption key
  - `ISSUER_URL` - Replit OIDC issuer (defaults to https://replit.com/oidc)
  - `REPL_ID` - Replit project identifier

### UI Dependencies
- **Radix UI**: Accessible component primitives
- **Lucide React**: Icon library
- **Google Fonts**: DM Sans font family

### Development Tools
- **Vite**: Development server with HMR
- **TypeScript**: Type checking across frontend and backend
- **esbuild**: Production server bundling