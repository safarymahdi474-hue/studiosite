# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The source defines three roles: administrators, staff/order requesters, and artists. Administrators manage the workspace and team; staff coordinate requests and projects; artists work on assigned creative projects.

## Product Purpose

VUNO is a Persian, right-to-left workspace for a creative agency. It brings project coordination and the agency's day-to-day creative operations into one role-aware application. Success means team members can understand project status, find the right work area, and complete administrative tasks without losing context.

## Positioning

A single internal workspace spanning creative production and agency operations: projects, employers, artist assignments, invoices, creative references, ideas, team administration, notifications, and backups.

## Operating Context

Used in a browser by a distributed creative-agency team. The application is Persian-first and RTL, with desktop as the dense working environment and mobile access for essential tasks.

## Capabilities and Constraints

The current source exposes dashboard, projects, personal projects, employers, invoices, artist invoices, prompt library, creative assets, advertising ideas, hearts and penalties, team administration, backups, notifications, and settings.

Preserve the existing API routes, authentication, role permissions, database records, backup/restore flows, financial calculations, and factual UI copy. Do not change the database schema or business logic as part of visual work. Confirm any production-only configuration against the deployed repository before changing it.

## Brand Commitments

Keep the VUNO name. The user supplied a VUNO agency PDF as a visual reference only; do not copy its résumé/portfolio text, contact details, claims, or project content into the application.

## Evidence on Hand

- VUNO 4.3 source archive and its existing application routes/components.
- User-uploaded `app/globals.css` with the malformed `.art` fragment removed.
- User-supplied Zain, Mawzoon, and MF Sadu font files.
- User-supplied VUNO agency PDF, for visual reference only.

## Product Principles

- Preserve user data and existing workflows.
- Make current location, status, and next actions easy to scan.
- Keep navigation continuous and avoid unnecessary reloads or loading flashes.
- Respect role-based access and the meaning of existing financial/status data.
- Prefer clarity and speed over decorative motion.

## Accessibility & Inclusion

Maintain RTL layout, readable Persian typography, visible keyboard focus, responsive behavior, and a meaningful reduced-motion experience.
