
# Pravah Ecosystem Dossier

## Overview
Pravah is an append-only event logging and trace reconstruction system that is part of the Tantra execution reality. It provides deterministic enforcement, replay-safe observability, and signed trace continuity.

## Current Maturity State
- **Convergence Readiness**: ~95-100% (Production-ready)
- **Key Features Implemented**:
  - HMAC-authenticated inter-service communication
  - Deterministic decision contracts with rejection taxonomy
  - Append-only event persistence using SQLite
  - Immutable event ordering with ordering_index
  - Trace reconstruction API
  - Replay protection using nonce cache
  - Health endpoints for all services
  - Docker Compose deployment setup

## Ownership Map
- **Core Service**: Entry point for client requests, validates caller identity
- **Sarathi Service**: Policy enforcement, decision-making
- **Executer Service**: Actual execution of approved actions
- **Pravah Service**: Append-only logging and trace reconstruction

## Execution Role Map
1. **Client** → Sends HMAC-signed request to Core
2. **Core** → Validates caller, creates trace/execution IDs, forwards to Sarathi
3. **Sarathi** → Enforces policy, logs decision, forwards to Executer if approved
4. **Executer** → Executes action, logs execution events
5. **Pravah** → Stores all events in append-only log, provides trace reconstruction API

## Architectural Overlaps
- All services share HMAC signing/verification utilities
- All services use same rejection taxonomy
- All services log events to Pravah
- Trace ID is preserved end-to-end throughout execution flow

## Boundary Conflicts
- No known boundary conflicts at this time

## Replay Readiness Status
- **Ready for Production**: Yes
- **Key Replay Features**:
  - All events stored in append-only order
  - Trace ID preserved across all services
  - Reconstruction API available at `/pravah/replay/:trace_id`
  - All events signed by originating service

## Deployment Readiness Status
- **Ready for Deployment**: Yes
- **Deployment Options**:
  - Local: `npm run start:all` (requires concurrently)
  - Docker Compose: `docker-compose up --build`
  - Cloud: Can deploy individual services to cloud providers

## Remaining Convergence Blockers
- None identified at this time

## Recommended Canonical Pravah Architecture
1. Continue using HMAC for inter-service authentication
2. Maintain append-only event log with immutable ordering
3. Preserve trace ID throughout entire execution flow
4. Expand policy engine in Sarathi for more complex policies
5. Consider adding Redis Streams or Kafka for high-throughput event logging
6. Add authentication/authorization to Pravah API endpoints
