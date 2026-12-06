# METRO

Digital Ordering & Batch Delivery Platform for
Metro Frozen Food Surabaya.

## Overview

METRO is a web-based ordering and delivery management
platform developed as part of the Asah 2026 Capstone Project.

## Tech Stack

- Frontend: React, Vite, Tailwind CSS
- Backend: Node.js, Express.js
- Database: PostgreSQL (Planned)
- ORM: Prisma (Planned)
- Data Science: Python
- AI Engineering: Python / AI API

## Project Structure

- client/ — Customer and Admin Web Application
- server/ — REST API and Business Logic
- data-science/ — Batch Delivery and Cost Estimation
- ai-service/ — AI Features
- docs/ — Technical Documentation

## Local Development

### Frontend

- cd client
- npm install
- npm run dev

### Backend

- cd server
- npm install
- npm run dev

## Setup Autentikasi

cd server
cp .env.example .env        # isi DATABASE_URL dan JWT_SECRET
npm install
npx prisma migrate dev --name init
npm run db:seed             # membuat akun admin (lihat ADMIN_EMAIL / ADMIN_PASSWORD di .env)
npm run dev

Endpoint: POST /api/auth/register, POST /api/auth/login,
POST /api/auth/logout, GET /api/auth/me.
Batasi rute dengan middleware: authenticate, authorize("ADMIN").

## Project Status

Initial frontend and backend setup completed.
Database integration and core features are in progress.
