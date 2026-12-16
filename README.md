<div align="center">

# ❄️ METRO FROZEN FOOD

### Digital Ordering & Batch Delivery Platform for Metro Frozen Food Surabaya

[![Project Status](https://img.shields.io/badge/Status-In%20Development-yellow?style=for-the-badge)](https://github.com)
[![Capstone](https://img.shields.io/badge/Asah%202026-Capstone%20Project-blue?style=for-the-badge)](https://github.com)
[![License](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)](LICENSE)

_Streamlining frozen food distribution with smart batch delivery optimization and seamless digital ordering._

[Overview](#-overview) • [Tech Stack](#-tech-stack) • [Project Structure](#-project-structure) • [Getting Started](#-getting-started) • [Authentication](#-authentication--api)

</div>

---

## 📖 Overview

**METRO FROZEN FOOD** is a web-based ordering and delivery management platform designed for **Metro Frozen Food Surabaya**. Developed as part of the **Asah 2026 Capstone Project**, the platform integrates digital ordering, inventory management, payment verification, and delivery coordination to improve the efficiency of frozen food distribution.

### 🎯 Problem Statement

Metro Frozen Food Surabaya, a local micro, small, and medium enterprise (MSME), faces challenges in managing customer orders and coordinating deliveries efficiently. Small orders distributed across different locations can result in relatively high delivery costs per order when each order is delivered separately, particularly when the delivery cost represents a significant portion of the purchase value.

Coordinating product availability across branches, order information, payments, and delivery schedules also requires a structured and integrated workflow. Without efficient coordination, it is more difficult to consolidate compatible orders and identify opportunities to reduce delivery costs.

### 💡 Proposed Solution

METRO provides a centralized digital ordering platform that connects customers with available products and fulfillment branches while supporting administrative order management and delivery planning.

The platform offers three fulfillment methods:

- **Self Pickup:** Customers collect their orders directly from the selected branch.
- **Direct Delivery:** Orders are delivered individually to the customer's destination.
- **Batch Delivery:** Compatible orders from the same fulfillment branch, delivery area, and scheduled delivery slot are grouped for combined delivery, subject to eligibility checks and administrative confirmation.

Batch Delivery is the project's core distribution-efficiency feature. Instead of treating every small order as an independent trip, the platform helps administrators identify compatible orders and compare the estimated operational costs of separate and combined deliveries. This approach aims to reduce unnecessary delivery trips, improve coordination, and create opportunities for more economical fulfillment.

The cost comparison is an estimate used for decision support, not a claim of realized savings. Customer delivery charges remain governed by the applicable shipping policy.

The platform also supports branch recommendations and an AI-powered shopping assistant to help customers make informed purchasing decisions.

> **📊 Dataset & Data Limitations:** The historical source dataset comes from primary business records provided by Metro Frozen Food. These records do not include customer IDs or actual historical delivery coordinates. The development environment also uses clearly identified demo data, including simulated inventory. Estimated delivery costs and savings are not measurements of actual operational outcomes.

### ✨ Key Capabilities

- **Customer Storefront:** Product catalog browsing, branch selection, cart management, checkout, and order history.
- **Admin Dashboard:** Centralized inventory control, order management, and manual payment verification; business analytics are in development.
- **Batch Delivery & Cost Estimation:** Data-driven grouping of compatible orders and comparative delivery cost estimation. Demo coverage and scheduling apply; route optimization is in development.
- **AI Integration:** Branch recommendations, an AI-powered shopping assistant, and persistent customer chat history under verification.

---

## 🛠 Tech Stack

| Domain             | Technologies                                                                                                                                                                                                                                                                                     |
| :----------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Frontend**       | ![React](https://img.shields.io/badge/React-20232A?style=flat&logo=react&logoColor=61DAFB) ![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat&logo=vite&logoColor=white) ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=flat&logo=tailwind-css&logoColor=white) |
| **Backend**        | ![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat&logo=nodedotjs&logoColor=white) ![Express.js](https://img.shields.io/badge/Express.js-000000?style=flat&logo=express&logoColor=white)                                                                                          |
| **Database & ORM** | ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-316192?style=flat&logo=postgresql&logoColor=white) • ![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=flat&logo=prisma&logoColor=white) • Supabase                                                                               |
| **Data Science**   | ![Python](https://img.shields.io/badge/Python-3776AB?style=flat&logo=python&logoColor=white) ![Jupyter](https://img.shields.io/badge/Jupyter-F37626?style=flat&logo=jupyter&logoColor=white)                                                                                                     |
| **AI Engineering** | ![Python](https://img.shields.io/badge/Python-3776AB?style=flat&logo=python&logoColor=white) • AI APIs                                                                                                                                                                                           |

---

## 📂 Project Structure

```text
metro-frozen-food/
├── client/          # Customer storefront and Admin web application (React + Vite)
├── server/          # REST API, authentication, and core business logic (Express.js)
├── data-science/    # Batch delivery algorithms, notebooks, and cost estimation models
├── ai-service/      # Microservice for AI-powered features and integrations
└── docs/            # Architecture diagrams, API specs, and technical documentation
```

---

## 🚀 Getting Started

Follow these instructions to set up and run the project locally on your machine.

### Prerequisites

- **Node.js** (a version compatible with the client and server package requirements)
- **npm** or **yarn**
- **PostgreSQL** (for database setup)
- **Python 3.10+** (for Data Science & AI services)

### 1. Backend & Database Setup

Navigate to the server directory, configure your environment variables for the designated development database, and verify migration status before running the application:

```bash
cd server

# Copy environment template and configure DATABASE_URL, JWT_SECRET, etc.
cp .env.example .env

# Install dependencies
npm install

# Check migration status and generate Prisma Client
npx prisma migrate status
npm run prisma:generate

# Start the development server
npm run dev
```

> **Shared database:** If migrations are pending, coordinate with the project lead before applying them. Use only an approved database target; apply existing migrations with `npx prisma migrate deploy` when authorized. Seed only an explicitly designated development or QA database. Never reset or reseed the shared database without approval.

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

| Method | Endpoint             | Description                             | Access        |
| :----- | :------------------- | :-------------------------------------- | :------------ |
| `POST` | `/api/auth/register` | Register a new customer account         | Public        |
| `POST` | `/api/auth/login`    | Authenticate user and issue token       | Public        |
| `POST` | `/api/auth/logout`   | Clear session / invalidate token        | Authenticated |
| `GET`  | `/api/auth/me`       | Retrieve current logged-in user profile | Authenticated |

---

## 📌 Project Status

- [x] Initial repository & monorepo folder architecture
- [x] Frontend & Backend boilerplate setup
- [x] Role-based authentication & database seeding
- [x] PostgreSQL (Supabase) & Prisma schema integration
- [x] Core ordering, inventory, and manual payment workflows
- [x] Admin-managed Batch Delivery and Data Science cost estimation (demo configuration)
- [x] AI branch recommendations and shopping assistant integration
- [x] Persistent AI chat history (implemented; verification tracked separately)
- [ ] Delivery route optimization
- [ ] Analytics & business insights
- [ ] Comprehensive regression testing and production deployment

---

<div align="center">
  <sub>Built with ❤️ by the <strong>A26 - C012 BaGuS Team</strong> — Asah 2026 Capstone Project</sub>
</div>
