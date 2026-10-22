# CrowdCast – Science Express Visitor Management System
## Software Requirements Specification (SRS)

**Project ID:** WD-02 & AIML-01  
**Version:** 1.0  
**Date:** 15 October 2026  
**Institute:** Swami Keshwanand Institute of Technology, Management & Gramothan, Jaipur  
**Department:** Information Technology  
**Session:** 2026–27

> This Markdown edition preserves the SRS's major sections, requirements, design descriptions, and repository-aligned technical details. The PDF/LaTeX version remains the page-formatted submission copy.

## Revision History

| Date | Version | Description | Author |
|---|---|---|---|
| 15/Oct/26 | 1.0 | Initial Software Requirements Specification for CrowdCast Science Express Visitor Management System. | Mayank Kumar |

# 1. Introduction

## 1.1 Purpose

This Software Requirements Specification defines the functional and non-functional requirements, system interfaces, architecture, data model, and principal workflows for CrowdCast – Science Express Visitor Management System. It provides a common reference for development, testing, deployment, evaluation, and future maintenance.

CrowdCast manages scheduled visits to a science exhibition through individual and school-group registration, slot booking, capacity enforcement, QR ticketing, entry/exit tracking, live crowd monitoring, visitor-flow prediction, analytics, and email notifications.

## 1.2 Need / Motivation

A scheduled visitor attraction needs a reliable way to control the number of visitors admitted per time slot, avoid overbooking, issue retrievable tickets, record attendance, understand current occupancy, estimate future demand, and communicate booking changes. Manual or disconnected workflows make these tasks harder to coordinate and audit.

CrowdCast centralizes these workflows in a web application backed by PostgreSQL/Neon and separate API, notification-worker, and machine-learning components.

## 1.3 Tools and Technologies

| Layer | Technology / responsibility |
|---|---|
| Frontend | React and Vite; public visitor, staff, and administrator interfaces |
| Backend API | Node.js and Express REST API |
| Database | PostgreSQL / Neon as the operational source of truth |
| Authentication and authorization | Clerk authentication and organization-based role access |
| Request protection | Arcjet integration |
| Ticketing | QR generation and browser-based scanning |
| Machine learning | Python, FastAPI, and a Random Forest visitor-flow model |
| Notifications | PostgreSQL notification outbox, dedicated worker, and Resend email service |
| Deployment | Render services and deployment blueprint |
| Reporting | Date-range analytics and CSV exports |

## 1.4 References

- [CrowdCast GitHub repository](https://github.com/mayank-kumar111/CrowdCast)
- [Engineering and operational documentation](https://github.com/mayank-kumar111/CrowdCast/blob/main/CROWDCAST_ENGINEERING_DOCUMENTATION.md)
- [Database schema](https://github.com/mayank-kumar111/CrowdCast/blob/main/database/schema.sql)
- [Render deployment blueprint](https://github.com/mayank-kumar111/CrowdCast/blob/main/render.yaml)

# 2. Market Survey

## 2.1 Objective

The market survey considers the general needs of visitor booking and venue-management systems: scheduled admission, capacity control, visitor identification, ticket validation, occupancy awareness, reporting, and communication. CrowdCast combines these needs in a single workflow tailored to a science exhibition and school-group visits.

## 2.2 Unexplored Areas

Potential areas for future improvement include collecting more observed attendance data for robust forecasting, conducting real-world pilot evaluation, improving operational alerts, and extending integrations after validating the current deployment and security model.

## 2.3 Comparative Study of Similar Solutions

General ticketing systems commonly provide reservations and ticket validation. CrowdCast additionally emphasizes slot-level capacity safety, entry/exit event tracking, live occupancy, school-group booking, prediction, administrative analytics, and asynchronous notification delivery. This is a qualitative scope comparison, not a claim that every competing product lacks these capabilities.

# 3. Requirements

## 3.1 Functional Requirements

| ID | Requirement |
|---|---|
| FR-01 | The system shall display available visit slots with date, time, capacity, and availability information. |
| FR-02 | The system shall register individual visitors. |
| FR-03 | The system shall register school groups with coordinator and school contact information. |
| FR-04 | The system shall create bookings for individual visitors and school groups. |
| FR-05 | The system shall validate slot capacity before accepting a booking. |
| FR-06 | Capacity-sensitive booking operations shall use transactional database controls to prevent concurrent overbooking. |
| FR-07 | The system shall generate a unique booking reference and confirmation code. |
| FR-08 | The system shall allow eligible visitors to retrieve their ticket and QR representation. |
| FR-09 | The system shall support booking cancellation when authorized and eligible, restoring the appropriate slot capacity. |
| FR-10 | The system shall support booking rescheduling when the destination slot has sufficient capacity. |
| FR-11 | Public users shall not be allowed to view, cancel, or reschedule a booking using only its booking reference. |
| FR-12 | The system shall issue signed, time-limited booking-management links and invalidate old versions after cancellation or rescheduling. |
| FR-13 | The system shall queue booking lifecycle notifications without making successful email delivery part of the booking transaction's success condition. |
| FR-14 | The system shall expose booking status and relevant booking information to authorized users. |
| FR-15 | Staff shall be able to validate tickets using QR or booking-reference workflows. |
| FR-16 | The system shall record visitor entry events. |
| FR-17 | The system shall record visitor exit events. |
| FR-18 | The system shall prevent duplicate entry or exit events for a booking through database constraints. |
| FR-19 | The system shall calculate current crowd occupancy from attendance events. |
| FR-20 | Staff shall be able to view live crowd information. |
| FR-21 | The system shall request visitor-flow predictions from the ML service using slot and booking features. |
| FR-22 | Peak-period predictions shall be presented as unavailable when observed history or evaluation does not meet readiness criteria. |
| FR-23 | Administrators shall be able to view date-range analytics, daily trends, utilization, attendance rate, and peak periods. |
| FR-24 | Administrators shall be able to export supported analytics as CSV. |
| FR-25 | The system shall authenticate protected staff and administrator functions. |
| FR-26 | The backend shall enforce role-based access for staff and administrators. |
| FR-27 | The system shall persist notification records in an outbox. |
| FR-28 | The notification worker shall process queued email notifications asynchronously. |
| FR-29 | The notification workflow shall record sent and failed outcomes, attempts, provider message IDs, and errors where applicable. |
| FR-30 | Notification delivery shall use idempotency keys to reduce duplicate provider sends. |
| FR-31 | The notification worker shall apply bounded retry handling. |
| FR-32 | Administrators shall be able to monitor notification queue statistics and worker health. |
| FR-33 | Administrators shall be able to requeue eligible failed notifications. |
| FR-34 | The system shall send booking confirmation, cancellation, and rescheduling notifications when a recipient email is available. |
| FR-35 | The system shall support a secure booking-management-link notification flow. |
| FR-36 | The deployment configuration shall support separate API, ML, frontend, and notification-worker services. |
| FR-37 | Services shall expose appropriate health checks for operational monitoring. |

## 3.2 Non-Functional Requirements

| ID | Requirement |
|---|---|
| NFR-01 | The system shall maintain data integrity through database constraints and transactions. |
| NFR-02 | The backend shall validate incoming request data. |
| NFR-03 | Protected operations shall enforce authentication and authorization on the server. |
| NFR-04 | Public booking management shall require a signed, time-limited token; a booking reference alone is not authorization. |
| NFR-05 | Production booking-management links shall use HTTPS. |
| NFR-06 | Secrets and credentials shall be configured through environment variables rather than committed to source control. |
| NFR-07 | External email-provider failures shall not roll back an already committed booking transaction. |
| NFR-08 | Notification processing shall be idempotent and use bounded retries. |
| NFR-09 | The system shall record operational errors and notification states for diagnosis. |
| NFR-10 | Data access shall use parameterized database queries. |
| NFR-11 | The application shall separate presentation, routing, business logic, persistence, and external integrations. |
| NFR-12 | The system shall support automated regression testing for critical backend workflows. |
| NFR-13 | The ML service shall validate prediction request fields and return explicit errors when a model is unavailable. |
| NFR-14 | Prediction outputs shall not be represented as statistically validated forecasts unless model-readiness checks support that conclusion. |
| NFR-15 | Deployment shall support independent operation of the API, ML service, frontend, and notification worker. |
| NFR-16 | Deployment shall provide service health checks. |
| NFR-17 | Database schema changes shall be applied through tracked migrations. |
| NFR-18 | Production readiness shall be evaluated separately from local build/test success. |

## 3.3 Hardware Requirements

- A modern desktop, laptop, tablet, or mobile device with a supported browser for visitors and staff.
- A camera-enabled device for QR scanning, or a supported manual booking-reference workflow.
- Server resources capable of running the web client, Express API, PostgreSQL connection, ML API, and notification worker.
- Stable network access for hosted services and third-party integrations.

## 3.4 Software Requirements

- A supported modern web browser.
- Node.js for the frontend/backend development and build workflows.
- Python for the FastAPI ML service and model pipeline.
- PostgreSQL / Neon database access.
- Configured Clerk, Arcjet, Resend, and ML-service settings as required by the deployment environment.
- Render configuration or equivalent hosting for the separated application services.

## 3.5 Agile Model

Development is organized into incremental modules: booking and visitor management; entry/exit and live crowd monitoring; ML prediction; authentication and role-based access; reports and analytics; and notifications. Each increment should be validated with tests and integrated with the existing system before proceeding to further hardening.

## 3.6 Business Process Model

The main process is:

1. A visitor browses available slots.
2. The visitor registers as an individual or registers a school group.
3. The API validates the request and checks slot capacity transactionally.
4. The system creates the booking, updates slot occupancy counters, and inserts notification-outbox records in the booking transaction.
5. The visitor retrieves the ticket/QR code.
6. Staff scan the ticket at entry and exit; visit events drive live occupancy.
7. Staff can consult predictions; administrators can view analytics and exports.
8. A separate notification worker processes queued messages and sends email through Resend.
9. Administrators monitor notification health and can requeue eligible failed notifications.

## 3.7 Supplementary Requirements

- Booking references must not be treated as authorization credentials.
- Management tokens must be signed, time-limited, and version-checked.
- Cancelling or rescheduling increments `management_version`, invalidating older management links.
- The notification outbox records delivery state independently from booking state.
- Prediction availability depends on observed attendance history and evaluation readiness.
- The deployed system must be tested in its target environment; local test success is not a production SLA.

# 4. System Architecture

## 4.1 Client–Server Architecture

The React/Vite frontend communicates with an Express REST API. The API validates requests, applies authentication/authorization where required, invokes service-layer business logic, and reads or writes PostgreSQL/Neon. Prediction requests are passed to a separate Python/FastAPI service. Notification records are created in the database and processed asynchronously by a dedicated worker that communicates with Resend.

## 4.2 Communications Interfaces

| Interface | Purpose |
|---|---|
| Browser ↔ Express API | Registration, booking, ticket, staff, administrator, analytics, and notification operations |
| Express API ↔ PostgreSQL / Neon | Persistent operational records, transactions, capacity control, attendance, analytics, and notification outbox |
| Express API ↔ ML API | Slot prediction and peak-period requests |
| Notification worker ↔ PostgreSQL / Neon | Fetch queued messages and persist delivery outcomes, attempts, and worker health |
| Notification worker ↔ Resend | Send email with idempotency keys and retain provider message IDs |
| Frontend ↔ Clerk | Authentication session and organization identity |

# 5. Design and Implementation

## 5.1 Product Features

- Individual visitor and school-group registration.
- Slot creation and capacity-safe booking.
- Unique booking references and confirmation codes.
- Ticket retrieval and QR scanning.
- Secure booking lookup, cancellation, and rescheduling using management tokens.
- Entry/exit event tracking and live crowd calculations.
- ML-powered visitor-flow prediction with explicit readiness checks.
- Role-protected staff and administrator dashboards.
- Date-range analytics and CSV exports.
- Asynchronous notification delivery with retries, idempotency, health monitoring, and administrator requeue.

## 5.2 Data Flow Diagrams

### DFD-0 — Context Level

External actors are Visitor, Staff, and Administrator. They interact with the CrowdCast System, which reads and writes the PostgreSQL/Neon database.

- Visitors submit registration and booking requests and receive booking or ticket status.
- Staff submit entry/exit scans and receive live crowd and prediction information.
- Administrators submit configuration, analytics, and notification-monitoring requests and receive reports and queue-health information.
- CrowdCast reads and writes operational records in PostgreSQL / Neon.

### DFD-1 — Major Functional Processes

The major processes are:

1. **Booking management** — registration, slot-capacity checks, booking creation, lookup, cancellation, and rescheduling.
2. **Entry/exit tracking** — ticket validation and visit-event recording.
3. **Analytics and prediction** — crowd calculations, reports, exports, and prediction requests.
4. **Notification processing** — outbox processing, email delivery, retry handling, and delivery-state updates.

The operational database stores slots, visitor profiles, school groups, bookings, and visit events. Booking lifecycle transactions enqueue notification-outbox records. The worker reads and updates those records asynchronously and delivers email through Resend.

### DFD-2 — Booking and Notification Processing

1. The visitor submits an individual or school-group booking request.
2. The API validates the registration and booking input.
3. The booking service locks and checks the target slot and verifies capacity.
4. The booking transaction creates the booking, updates capacity-related values, and inserts notification-outbox records.
5. After commit, the worker claims queued notification records and attempts delivery through Resend.
6. The worker records success or failure, provider message ID, attempt count, and error details where applicable.
7. Failed notifications may be requeued by an authorized administrator.

## 5.3 Entity–Relationship Diagram

The core relational entities are `slots`, `visitors`, `school_groups`, `bookings`, `visit_events`, and `notifications`.

| Entity | Purpose | Important constraints / relationships |
|---|---|---|
| Slots | Defines a date and time window available for booking. | Capacity must be positive; end time must be later than start time; booking count must not exceed capacity; date and start time are unique. |
| Visitors | Stores reusable individual visitor profile information. | Email is unique; visitor is connected to individual bookings. |
| School groups | Stores school-group coordination and group composition information. | Student and staff counts are constrained to valid values. |
| Bookings | Connects a visitor or school group to a slot. | Exactly one owner is required; booking reference and confirmation code are unique. |
| Visit events | Stores entry and exit scan events. | Booking reference is required; event type is entry or exit; partial unique indexes enforce at most one entry and one exit per booking. |
| Notifications | Stores asynchronous email communication state. | Status is queued, sent, or failed; notification key is unique; attempt count cannot be negative. |

Each booking references exactly one slot and has either an individual visitor or a school group as its owner, never both. A visitor, school group, or slot may be associated with multiple bookings. A booking can have multiple visit-event and notification records. A notification may retain a null booking reference if its booking is deleted.

## 5.4 Class Diagram Design

The logical class view combines the persisted entities with service responsibilities. Attribute names follow the PostgreSQL schema; database columns are shown in snake_case.

- **Booking service:** booking creation, cancellation, rescheduling, and capacity validation.
- **Visitor service:** individual visitor registration.
- **School-group service:** school-group registration.
- **Visit-event service:** entry/exit recording and crowd state.
- **Analytics service:** operational-history aggregation and reporting.
- **Prediction integration:** translates slot data into ML API requests and interprets prediction results.
- **Notification service:** creates and queries notification outbox records.
- **Notification delivery service:** processes queued records, applies bounded retries, stores provider message IDs, and records errors.
- **Notification worker:** invokes notification processing and maintains runtime metrics.

Each booking is associated with one slot and has exactly one owner: either an individual visitor or a school group. A booking may have multiple visit events and notification records. Public booking lookup, cancellation, and rescheduling require a signed, time-limited management token; the booking reference alone is not authorization.

## 5.5 Use Case Diagram

### Primary actors

- **Visitor:** browse slots, create an individual or school booking, retrieve a ticket, request a secure management link, cancel, or reschedule a booking.
- **Staff:** scan QR/reference tickets, record entry/exit, view live crowd state, and view predictions.
- **Administrator:** manage slots, view/export analytics, monitor notifications, and requeue eligible failed notifications.

Clerk and Arcjet provide authentication/security middleware; PostgreSQL/Neon persists data; Resend delivers email; and the ML service supports prediction requests. These are supporting integrations rather than human actors.

| Use case | Actor | Expected result |
|---|---|---|
| Browse slots | Visitor | Available time slots are displayed. |
| Create booking | Visitor / school coordinator | A valid booking is created if capacity and validation rules pass. |
| Retrieve ticket | Visitor | Ticket details and QR representation are displayed. |
| Request management link | Visitor | A secure, time-limited management link is queued without revealing whether a booking reference exists. |
| Cancel booking | Visitor | An eligible booking is cancelled with valid authorization and capacity is restored. |
| Reschedule booking | Visitor | Booking moves to another valid slot if capacity permits; older token is invalidated. |
| Scan ticket | Staff | QR/reference is validated against a booking. |
| Record entry/exit | Staff | Visit event is recorded and crowd state is updated. |
| View live crowd | Staff / Admin | Current crowd information is displayed. |
| View prediction | Staff / Admin | Future slot-demand prediction is returned when available. |
| Manage slots | Admin | Time slots are created or administratively changed. |
| View/export analytics | Admin | Date-range statistics are displayed and supported data can be exported as CSV. |
| Monitor notifications | Admin | Queued, sent, failed, and provider state is visible. |
| Requeue failed notification | Admin | An eligible failed notification is returned to the queue. |

## 5.6 Sequence Diagram — Transactional Booking and Asynchronous Notification Delivery

Individual and school-group registration use separate public endpoints. Registration/profile persistence precedes booking creation. Booking creation, slot-capacity updates, and notification-outbox insertion occur within the booking transaction; the worker processes the outbox after the transaction commits. For eligible confirmation, reschedule, and management-link notifications, the worker may append a signed, time-limited management link.

## 5.7 Booking State Model

A booking is created directly with status `confirmed` after the transactional capacity check succeeds. Rescheduling changes its status to `rescheduled`; cancellation changes it to `cancelled`; a successful exit scan changes it to `completed`. A rescheduled booking may be rescheduled again. The database permits `pending`, but the current booking-creation service does not create bookings in that state.

## 5.8 Notification State Model

Notification records move from `queued` to `sent` after successful provider delivery, or to `failed` when delivery cannot be completed within the retry policy. An authorized administrator may requeue an eligible failed notification. The worker records attempts and provider outcomes; idempotency keys help avoid duplicate sends.

# 6. Conclusion and Future Scope

CrowdCast integrates visitor registration, time-slot management, capacity control, QR ticketing, attendance tracking, crowd monitoring, analytics, visitor-flow prediction, role-based access, and asynchronous communication.

The system demonstrates:

1. **Transactional correctness:** capacity-sensitive operations use database transactions and locking.
2. **Separation of concerns:** frontend, API, business services, persistence, integrations, worker, and ML service are separated.
3. **Backend authorization:** protected staff and administrator actions are enforced on the server.
4. **Event-based attendance:** entry and exit are persisted events used for occupancy calculations.
5. **Asynchronous integration:** notification delivery is an outbox workflow and does not determine booking transaction success.

Future work includes gathering more observed attendance history, evaluating ML performance on a sufficient dataset, completing production email-domain setup, performing real-world pilot tests, and continuing production hardening.

# 7. UN Sustainable Development Goals

| SDG No. | SDG Title | Relevance to CrowdCast |
|---|---|---|
| 4 | Quality Education | Supports organized access to science exhibitions and school-group educational visits. |
| 9 | Industry, Innovation and Infrastructure | Demonstrates integrated use of cloud services, web APIs, PostgreSQL, machine learning, QR technology, and secure service architecture. |
| 11 | Sustainable Cities and Communities | Supports controlled visitor scheduling and crowd monitoring for public or educational venues. |
| 12 | Responsible Consumption and Production | Encourages paper-light workflows through digital registration, QR tickets, notifications, and electronic reports. |
| 16 | Peace, Justice and Strong Institutions | Provides authenticated access, role-based authorization, structured records, and controlled administrative operations. |
| 17 | Partnerships for the Goals | Demonstrates integration between application, identity, database, ML, email, and cloud deployment services. |

# 8. Requirement Traceability Summary

| Area | Primary requirement IDs | Implementation component | Validation method |
|---|---|---|---|
| Booking | FR-01–FR-14 | React registration pages, Express booking services, PostgreSQL | API tests, database validation, integration testing |
| Entry / Exit | FR-15–FR-20 | Visit-event service, scanner pages, PostgreSQL | API tests, scanner verification, database constraints |
| Prediction | FR-21–FR-22 | Python dataset/model pipeline, FastAPI, Express ML client | ML API tests, integration tests, health checks |
| Analytics | FR-23–FR-24 | Analytics service and administrator dashboard | API tests, UI verification, export validation |
| Authentication | FR-25–FR-26 | Clerk integration and backend RBAC middleware | Authorization and protected-route tests |
| Notifications | FR-27–FR-35 | Notification service, worker, Resend integration, admin UI | Unit tests, API tests, provider integration verification |
| Deployment | FR-36–FR-37, NFR-16–NFR-18 | Render Blueprint, API, ML, worker services | Build/deployment validation and health checks |
| Quality | NFR-01–NFR-18 | Application architecture, database constraints, CI/CD, tests | Automated regression, deployment testing, operational verification |

---

**Document note:** The diagrams in the LaTeX/PDF edition are rendered figures. This Markdown edition records the same diagram intent in text and tables so it remains readable in GitHub's Markdown viewer. The page-specific cover spacing and typography are specific to the LaTeX/PDF edition.
