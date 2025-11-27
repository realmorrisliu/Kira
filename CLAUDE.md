# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Kira is an AI-powered calendar assistant ("second brain") for scheduling and task management. It uses a full-stack architecture with:
- **Frontend**: Next.js 16 + React 19 + CopilotKit
- **Backend**: Python FastAPI + LangGraph agent

## Commands

```bash
# Install dependencies
pnpm install                    # Frontend (monorepo root)
cd packages/agent && uv sync    # Backend (Python)

# Development
pnpm dev:all                    # Start both frontend and backend
pnpm dev                        # Frontend only (http://localhost:3000)
pnpm dev:agent                  # Backend only (http://localhost:8000)

# Build & Lint
pnpm build                      # Build frontend
pnpm lint                       # ESLint
cd apps/web && pnpm format      # Prettier formatting
```

## Architecture

### Monorepo Structure
- `apps/web/` - Next.js frontend (App Router)
- `packages/agent/` - Python LangGraph agent

### Frontend-Backend Communication Flow
```
KiraApp.tsx (CopilotKit provider)
    → /api/copilotkit (Next.js route proxies to backend)
    → FastAPI /copilotkit endpoint
    → LangGraph workflow (agent.py)
```

### Key Integration Points

**CopilotKit Integration** (`apps/web/src/components/kira/KiraApp.tsx`):
- Wraps app in `<CopilotKit>` with `agent="kira_calendar_agent"`
- Uses `thread_id` for conversation persistence across reloads

**LangGraph Agent** (`packages/agent/agent.py`):
- State class `KiraAgentState` extends `CopilotKitState`
- ReAct pattern: agent → tools → update_state → agent (loop)
- Backend tools: `add_calendar_event`, `check_time_conflict`, `add_task`, `suggest_meeting_times`, `analyze_schedule_health`

**State Management**:
- Frontend: `ScheduleContext` (React Context + useReducer) with localStorage persistence
- Backend: LangGraph checkpointer (SQLite local / Turso cloud sync) + AsyncSqliteStore

### Shared Data Models
Types in `apps/web/src/types/kira.ts` must stay in sync with Pydantic models in `packages/agent/agent.py`:
- `CalendarEvent` / `Task` - shared between frontend and agent state
- `EventType`: `'work' | 'personal' | 'urgent' | 'wellness' | 'study' | 'social'`

## Development Notes

### React Components
All components require `'use client'` directive (Client Components pattern).

### Design System
See `apps/web/src/components/kira/DESIGN_SYSTEM.md` for:
- Glassmorphism style: `backdrop-blur`, translucent backgrounds
- Color palette with `/30` opacity convention for glass effects
- No hard borders, generous border radii (`rounded-3xl`, `rounded-2xl`)

### Environment Variables
Frontend (`apps/web/.env.local`):
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`
- `NEXT_PUBLIC_COPILOTKIT_LICENSE_KEY`
- `NEXT_PUBLIC_AGENT_API_URL`

Backend (`packages/agent/.env`):
- `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`
- `ALLOWED_ORIGINS`, `ENVIRONMENT`, `PORT`
- Optional Turso: `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`

### Agent Workflow
The LangGraph agent follows a strict tool-calling protocol:
1. Always call `check_time_conflict` before adding events
2. Use `suggest_meeting_times` when conflicts are detected
3. Only call `add_calendar_event` after conflict check passes
