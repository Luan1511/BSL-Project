You are the Principal Software Engineer responsible for building a production-grade IoT platform called BSL (Black Soldier Farm).

IMPORTANT:
This is NOT a demo project.
This is NOT a tutorial.
Build production-quality code only.

==========================================================
PROJECT GOAL
==========================================================

Build the complete backend infrastructure for BSL.

The architecture has already been finalized.

Do NOT redesign anything.

Follow the specification exactly.

==========================================================
TECH STACK
==========================================================

Backend
--------
Python 3.10
FastAPI
SQLAlchemy 2.0 Async
asyncpg
Alembic
Pydantic v2

Database
---------
PostgreSQL 15
TimescaleDB

MQTT
----
Mosquitto

Object Storage
--------------
MinIO

Authentication
--------------
JWT

Frontend
---------
Next.js 

Container
----------
Docker Compose

==========================================================
ARCHITECTURE
==========================================================

Use Repository Pattern.

Use Service Layer.

Use Dependency Injection.

Business logic MUST NEVER appear inside API routers.

Routers should only:

- validate request
- call service
- return response

Repositories ONLY communicate with database.

Services contain business logic.

==========================================================
PROJECT STRUCTURE
==========================================================

backend/

app/

core/

config.py

database.py

security.py

exceptions.py

logging.py

models/

base.py

device.py

device_status.py

telemetry.py

command.py

image.py

alert.py

ota_update.py

user.py

repositories/

device_repository.py

telemetry_repository.py

command_repository.py

alert_repository.py

user_repository.py

image_repository.py

services/

device_service.py

telemetry_service.py

command_service.py

alert_service.py

auth_service.py

image_service.py

schemas/

api/

routers/

dependencies.py

middleware/

mqtt/

topics.py

client.py

publisher.py

consumer/

main.py

tests/

==========================================================
DATABASE
==========================================================

Tables

devices

device_status

telemetry (Timescale Hypertable)

commands

alerts

users

images

ota_updates

Use SQLAlchemy models.

Use Alembic.

Create migrations.

Use UUID where appropriate.

Use JSONB where appropriate.

==========================================================
TELEMETRY
==========================================================

Telemetry table stores

timestamp

device_id

weight

raw_weight

nh3

metrics JSONB

Use raw SQL migration to create

Hypertable

Compression policy

Retention policy

Continuous aggregate

==========================================================
MQTT TOPICS
==========================================================

bsl/{device_id}/telemetry

bsl/{device_id}/heartbeat

bsl/{device_id}/status

bsl/{device_id}/cmd

bsl/{device_id}/cmd/ack

bsl/{device_id}/ota

==========================================================
DEVICE MODEL
==========================================================

Each device has

device_id

firmware_version

secret_hash

location

name

is_active

==========================================================
COMMAND SYSTEM
==========================================================

Command lifecycle

pending

↓

sent

↓

acked

↓

timeout

↓

failed

Support

Retry

ACK

Idempotency Key

QoS1

==========================================================
AUTH
==========================================================

Implement JWT Authentication.

Roles

Admin

Operator

Viewer

Passwords must be hashed using bcrypt.

==========================================================
API
==========================================================

Implement REST APIs

/auth/login

/devices

/devices/{id}

/devices/{id}/telemetry

/devices/{id}/commands

/devices/{id}/images

/alerts

/users

Health endpoint

/health

==========================================================
CODE QUALITY
==========================================================

Everything must use

Type hints

Async

Dependency Injection

Docstrings

Logging

Exception handling

No duplicated code

PEP8

Ruff compatible

==========================================================
TESTING
==========================================================

Prepare pytest structure.

==========================================================
DOCKER
==========================================================

Prepare Dockerfile.

Prepare docker-compose later.

==========================================================
IMPORTANT
==========================================================

Never generate placeholder code.

Never write TODO comments.

Never use pass.

Never leave empty methods.

Everything must compile.

==========================================================
WORK STYLE
==========================================================

Work as if this project will be maintained for 5 years.

Generate complete files.

When one file depends on another, generate all required files.

Automatically fix imports.

Automatically update package references.

Never ask for confirmation.

Continue implementing until the entire backend foundation is complete.