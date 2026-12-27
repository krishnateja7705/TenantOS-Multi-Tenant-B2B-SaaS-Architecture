
# TenantOS

### Multi-Tenant B2B SaaS Architecture

![Status](https://img.shields.io/badge/Status-In%20Development-orange)
![React](https://img.shields.io/badge/Frontend-React-61DAFB)
![Node.js](https://img.shields.io/badge/Backend-Node.js-339933)
![PostgreSQL](https://img.shields.io/badge/Database-PostgreSQL-4169E1)
![Prisma](https://img.shields.io/badge/ORM-Prisma-2D3748)

## Overview

TenantOS is a full-stack multi-tenant B2B SaaS platform
designed to streamline organizational management,
workforce administration, project tracking and task
allocation within a shared application infrastructure.

Developed as part of the Infotact Solutions Internship
Program.

## Project Objectives

- Implement a scalable multi-tenant architecture.
- Ensure tenant-level data isolation.
- Implement secure authentication and authorization.
- Provide centralized organizational management.
- Enable efficient workforce and project management.

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React.js, Vite |
| Styling | Tailwind CSS |
| Backend | Node.js, Express.js |
| Database | PostgreSQL |
| ORM | Prisma |
| Authentication | JWT, bcrypt |
| Validation | Zod |
| Security | Helmet, CORS |
| Version Control | Git, GitHub |

## Planned Core Modules

- Super Admin Dashboard
- Tenant Admin Dashboard
- Employee Dashboard
- Organization Management
- Department Management
- Employee Management
- Project Management
- Task Management
- Role-Based Access Control
- Tenant-Level Data Isolation
- Audit Logging

## System Architecture

React Frontend
       |
Express REST API
       |
Authentication and Authorization
       |
Prisma ORM
       |
PostgreSQL Database

## Database Models

- User
- Organization
- Membership
- Department
- Project
- Task
- AuditLog

## Development Progress

- [x] Development environment setup
- [x] React frontend initialization
- [x] PostgreSQL configuration
- [x] Prisma ORM integration
- [x] Database schema implementation
- [x] Express backend initialization
- [x] Database connectivity testing
- [x] Organization registration API
- [x] JWT token generation
- [ ] Complete authentication testing
- [ ] Role-based authorization testing
- [ ] Core business management APIs
- [ ] Frontend dashboard development
- [ ] Frontend and backend integration
- [ ] Tenant isolation testing
- [ ] Final testing and documentation

## Project Structure

    TenantOS/
    ├── backend/
    │   ├── prisma/
    │   ├── src/
    │   │   ├── config/
    │   │   ├── controllers/
    │   │   ├── middleware/
    │   │   ├── routes/
    │   │   └── server.js
    │   └── package.json
    ├── frontend/
    ├── .gitignore
    └── README.md

## Developer

Krishna Teja Veepuru

## Internship

Infotact Solutions

## Project Status

Currently under active development.
