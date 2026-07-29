
Act as a Principal Software Architect with experiences designing production IoT platforms, distributed backend systems, cloud-native architectures, edge AI, and time-series databases.

DO NOT immediately generate code.

Your first responsibility is to perform an architecture review and technology selection.

========================================
PROJECT
=======

Project name:
BSL (Black Soldier Farm)

The system is an IoT platform for monitoring and controlling Black Soldier Fly Larvae bins.

The product is expected to evolve into a real commercial product rather than an academic demo.

The architecture must support future scaling.

========================================
SYSTEM DESCRIPTION
==================

Each BSFL bin contains:

- ESP32-S3
- Camera
- Loadcell (HX711)
- MQ135 gas sensor (Amonia)
- 4 relays
- future additional sensors

Every device has a unique ID, for example:

BSFL_BIN_04

Each device periodically sends:

- weight
- raw weight
- NH3
- heartbeat
- camera metadata

Sometimes uploads an image.

Users can:

- View realtime dashboard
- Monitor historical sensor data
- Send commands

Commands include:

- relay_1
- relay_2
- relay_3
- relay_4
- capture image
- tare loadcell
- reboot esp32

Future features:

- TinyML inference
- AI prediction
- image classification
- automatic feeding
- anomaly detection
- notifications
- scheduling
- multi-user
- role management
- OTA update
- mobile app

========================================
CURRENT HARDWARE
================

Development:

Windows

Deployment:

Raspberry Pi 4
8GB RAM

Docker

Later:

Cloud VPS

========================================
REQUIREMENTS
============

Everything should be FREE and open source.

Preferred stack:

Python

FastAPI

Docker

PostgreSQL

TimescaleDB

MQTT

Next.js

The backend should be maintainable for at least 1 years.

========================================
I NEED YOU TO RESEARCH
======================

Please perform a deep architecture review and justify every decision.

I don't want quick answers.

I want production-grade recommendations.

========================================
QUESTIONS
=========


Should SQLAlchemy still be used?

Compare:

SQLAlchemy

SQLModel

Tortoise ORM

Prisma

Raw SQL

Explain long-term maintenance.

---

Should the backend be synchronous or asynchronous?

Discuss:

asyncpg

psycopg

SQLAlchemy Async

When async becomes useful.

Potential complexity.

---

Should MQTT broker write directly into PostgreSQL?

Or should every message pass through FastAPI?

Or use another architecture?

Discuss:

MQTT Broker

MQTT Consumer

Background Worker

Queue

Event-driven architecture

CQRS

Repository Pattern

Service Layer

Explain the cleanest architecture.

---

Recommend the best MQTT broker.

Compare:

Mosquitto

EMQX

HiveMQ CE

VerneMQ

NanoMQ

Considering Raspberry Pi.

---

Recommend the best Timeseries database.

Compare:

TimescaleDB

InfluxDB

QuestDB

ClickHouse

Explain why.

---

Should images be stored:

inside PostgreSQL

filesystem

MinIO

S3

Explain tradeoffs.

---

Recommend authentication.

JWT

OAuth

Keycloak

Clerk

Better Auth

Should Raspberry Pi authenticate devices?

---

How should ESP32 authenticate?

API key

JWT

Mutual TLS

Certificates

Device Secret

HMAC

Explain security.

---

How should command execution work?

Current implementation:

Dashboard writes command.

ESP32 polls.

Propose a better production design.

Include ACK.

Retry.

Timeout.

Offline device.

Idempotency.

---

Recommend production Docker architecture.

How many containers?

Should MQTT, backend, database, frontend all be isolated?

How should networking work?

---

Recommend project folder structure.

Must support:

backend

frontend

database

mqtt

ai

shared

docker

scripts

docs

CI/CD

tests

---

Should telemetry and current status be stored separately?

Design database schema.

Need tables for:

devices

telemetry

device_status

commands

images

users

alerts

OTA

Explain indexes.

Explain hypertables.

---

Recommend deployment strategy.

Temp:

Windows Docker

The first year:

Raspberry Pi Docker Compose

Further future:

Kubernetes?

Should the architecture anticipate migration?

---

Recommend monitoring.

Prometheus

Grafana

Loki

Healthcheck

Metrics

Tracing

Logging

---

Finally,

Produce ONE FINAL architecture.

No alternatives.

Choose exactly ONE stack.

Justify every technology.

Explain why rejected alternatives were not chosen.

Produce:

- Architecture diagram
- Data flow
- Folder structure
- Docker architecture
- Database schema
- MQTT topic design
- API design
- Deployment plan
- Scaling strategy

========================================

IMPORTANT

Do NOT optimize for simplicity.

Optimize for:

Maintainability

Scalability

Production readiness

Clean architecture

Long-term development (3–5 years)

Assume a small development team (1–3 engineers).

Only after the architecture is finalized should implementation begin.
