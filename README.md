<div align="center">

# ❄️ METRO
### Digital Ordering & Batch Delivery Platform for Metro Frozen Food Surabaya

[![Project Status](https://img.shields.io/badge/Status-In%20Development-yellow?style=for-the-badge)](https://github.com)
[![Capstone](https://img.shields.io/badge/Asah%202026-Capstone%20Project-blue?style=for-the-badge)](https://github.com)
[![License](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)](LICENSE)

*Streamlining frozen food distribution with smart batch delivery optimization and seamless digital ordering.*

[Overview](#-overview) • [Tech Stack](#-tech-stack) • [Project Structure](#-project-structure) • [Getting Started](#-getting-started) • [Authentication](#-authentication--api)

</div>

---

## 📖 Overview

**METRO** is a comprehensive web-based ordering and delivery management platform built specifically for **Metro Frozen Food Surabaya**. Developed as part of the **Asah 2026 Capstone Project**, this platform bridges the gap between customer ordering convenience and efficient logistics management through data-driven batch delivery optimization and intelligent cost estimation.

> **📊 Dataset & Data Limitations:** Seluruh dataset yang digunakan pada pengembangan dan pemodelan proyek ini bersumber **100% dari catatan primer UMKM Metro Frozen Food**, dengan keterbatasan alami berupa belum tersedianya ID pelanggan (*customer ID*) maupun log koordinat alamat pengiriman riil pada pencatatan historis.

### ✨ Key Capabilities (Planned & In-Progress)
- **Customer Storefront:** Seamless product catalog browsing, cart management, and real-time order tracking.
- **Admin Dashboard:** Centralized inventory control, order verification, and sales analytics.
- **Batch Delivery & Cost Estimation:** Data science-powered routing and delivery cost calculation tailored for cold-chain logistics.
- **AI Integration:** Smart recommendations and automated customer/operational assistance.

---

## 🛠 Tech Stack

| Domain | Technologies |
| :--- | :--- |
| **Frontend** | ![React](https://img.shields.io/badge/React-20232A?style=flat&logo=react&logoColor=61DAFB) ![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat&logo=vite&logoColor=white) ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=flat&logo=tailwind-css&logoColor=white) |
| **Backend** | ![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat&logo=nodedotjs&logoColor=white) ![Express.js](https://img.shields.io/badge/Express.js-000000?style=flat&logo=express&logoColor=white) |
| **Database & ORM** | ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-316192?style=flat&logo=postgresql&logoColor=white) *(Planned)* • ![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=flat&logo=prisma&logoColor=white) *(Planned)* |
| **Data Science** | ![Python](https://img.shields.io/badge/Python-3776AB?style=flat&logo=python&logoColor=white) ![Jupyter](https://img.shields.io/badge/Jupyter-F37626?style=flat&logo=jupyter&logoColor=white) |
| **AI Engineering** | ![Python](https://img.shields.io/badge/Python-3776AB?style=flat&logo=python&logoColor=white) • AI APIs |

---

## 📂 Project Structure

```text
metro-frozen-food/
├── client/          # Customer storefront and Admin web application (React + Vite)
├── server/          # REST API, authentication, and core business logic (Express.js)
├── data-science/    # Batch delivery algorithms, notebooks, and cost estimation models
├── ai-service/      # Microservice for AI-powered features and integrations
└── docs/            # Architecture diagrams, API specs, and technical documentation

---

## 🚀 Getting Started

Follow these instructions to set up and run the project locally on your machine.

### Prerequisites
- **Node.js** (v18+ recommended)
- **npm** or **yarn**
- **PostgreSQL** (for database setup)
- **Python 3.10+** (for Data Science & AI services)

### 1. Backend & Database Setup

Navigate to the server directory, configure your environment variables, and run database migrations:

```bash
cd server

# Copy environment template and configure DATABASE_URL, JWT_SECRET, etc.
cp .env.example .env

# Install dependencies
npm install

# Run Prisma migrations
npx prisma migrate dev --name init

# Seed initial admin account (uses ADMIN_EMAIL & ADMIN_PASSWORD from .env)
npm run db:seed

# Start the development server
npm run dev
```

### 2. Frontend Setup

Open a new terminal window, navigate to the client directory, and start the Vite development server:

```bash
cd client

# Install dependencies
npm install

# Start the frontend application
npm run dev
```

---

## 🔐 Authentication & API

The backend implements role-based access control (RBAC) using JWT. Protected routes are guarded using `authenticate` and `authorize("ADMIN")` middlewares.

### Core Auth Endpoints

| Method | Endpoint | Description | Access |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Register a new customer account | Public |
| `POST` | `/api/auth/login` | Authenticate user and issue token | Public |
| `POST` | `/api/auth/logout` | Clear session / invalidate token | Authenticated |
| `GET` | `/api/auth/me` | Retrieve current logged-in user profile | Authenticated |

---

## 📌 Project Status

- [x] Initial repository & monorepo folder architecture
- [x] Frontend & Backend boilerplate setup
- [x] Role-based authentication & database seeding
- [ ] Full PostgreSQL & Prisma schema integration
- [ ] Core ordering, inventory, and batch delivery workflows
- [ ] Data Science & AI service API integration

---

<div align="center">
  <sub>Built with ❤️ by the <strong>BaGuS Team</strong> — Asah 2026 Capstone Project</sub>
</div>