# Operaton

_Provides an Operaton BPMN process engine with APIs for managing deployments, process instances and a self-documenting
catalog of external task workers that can be used as building blocks in BPMN process models._

Copied into this repository on 2026-12-23 from
[Sundsvallskommun/api-service-operaton](https://github.com/Sundsvallskommun/api-service-operaton), `main` at `4fd82bf`.
The rescue service's process models and the `operaton-workers-rtjmanagement` module come from its branch `rtj` at
`9d0c501`. The modules for CareManagement, FinancialAid, ekonomiskt bistånd and SupportManagement were left out, as was
the branch's nightly job that deleted every process instance.

## Getting Started

### Prerequisites

- **Java 25 or higher**
- **Maven**
- **MariaDB**
- **Git**
- **[Dependent Microservices](#dependencies)**

### Installation

1. **Clone the repository:**

   ```bash
   git clone https://github.com/Public-Service-as-a-Service/rtj-application.git
   cd rtj-application/operaton
   ```
2. **Configure the application:**

   Before running the application, you need to set up configuration settings.
   See [Configuration](#Configuration)

   **Note:** Ensure all required configurations are set; otherwise, the application may fail to start.

3. **Ensure dependent services are running:**

   If this microservice depends on other services, make sure they are up and accessible. See [Dependencies](#dependencies) for more details.

4. **Build and run the application:**

   ```bash
   mvn spring-boot:run
   ```

## Dependencies

This microservice depends on the following services:

- **Messaging**
  - **Purpose:** Sends email and SMS on behalf of BPMN processes via the `send-email` and `send-sms` external task workers.
  - **Repository:** [api-service-messaging](https://github.com/Sundsvallskommun/api-service-messaging)
  - **Setup Instructions:** Refer to its documentation for installation and configuration steps.
- **RtjManagement**
  - **Purpose:** Verifies applications and records decisions, statuses, permits and remisser on the rescue service's errands.
  - **Repository:** [`rtj-management`](../rtj-management/) in this repository.

Ensure that these services are running and properly configured before starting this microservice.

## API Documentation

Access the API documentation via Swagger UI:

- **Swagger UI:** [http://localhost:8080/api-docs](http://localhost:8080/api-docs)

Architecture and integration notes are in [docs/](docs/README.md).

## Usage

### API Endpoints

Refer to the [API Documentation](#api-documentation) for detailed information on available endpoints. The service exposes four endpoint groups, all scoped by `{municipalityId}`:

- **Deployments** (`/{municipalityId}/deployments`) — upload and list BPMN/DMN files
- **Processes** (`/{municipalityId}/process-definitions`, `/{municipalityId}/process-instances`) — start and inspect process instances
- **Topics** (`/{municipalityId}/topics`) — catalog of available external task workers with their input/output variable contracts

### Example Request

```bash
curl -X GET http://localhost:8080/2281/topics
```

### Available Worker Topics

External task workers are registered automatically at startup via the `@TopicWorker` annotation and become available as reusable building blocks in BPMN process models. The live catalog is always reachable at `GET /{municipalityId}/topics`.

The topics are listed in [docs/architecture.md](docs/architecture.md#worker-topics).

## Configuration

Configuration is crucial for the application to run successfully. Ensure all necessary settings are configured in `application.yml`.

### Key Configuration Parameters

- **Server Port:**

  ```yaml
  server:
    port: 8080
  ```
- **Database Settings:**

  ```yaml
  spring:
    datasource:
      url: jdbc:mariadb://localhost:3306/your_database
      username: your_db_username
      password: your_db_password
  ```
- **Service Keys:**

  Each caller has its own key and sends it in `Authorization: Bearer`. Required: `NYCKEL_ARENDETJANST` (rtj-management calls
  this service) and `NYCKEL_PROCESSMOTOR` (this service calls rtj-management). `NYCKEL_MODELLERARE` lets the process modeler
  in. At least 32 characters, for example from `openssl rand -hex 32`. Swagger UI and Cockpit need a key too, so a browser
  cannot open them directly.

- **Operaton Admin User:**

  No admin user is configured by default. To get a Cockpit admin, set `OPERATON_BPM_ADMIN_USER_ID` and
  `OPERATON_BPM_ADMIN_USER_PASSWORD`. The engine creates the user once, on a database that lacks it.

- **Rescue Service:**

  `FORBUND` names the file in [`forbund/`](../forbund/) with the settings of the rescue service this installation belongs
  to, for example `medelpad`. The process models read its name, sender address and county board. Required:
  the service does not start without it, or when the file is incomplete. The files are built into the service.

- **Process Variables:**

  ```yaml
  operaton:
    history:
      suppressed-variables: aVariable,anotherVariable
    variables:
      max-string-length: 4000
  ```

  `suppressed-variables` lists process variables the engine writes no history for; it is empty by default. `max-string-length` is the
  longest string variable the engine accepts; a longer one fails naming the variable. The engine's column holds 4000
  characters, so a higher value only moves the failure to the database.

- **Models Deployed at Startup:**

  ```yaml
  operaton:
    deploy-at-startup: bpmn/egensotning.bpmn
  ```

  Files on the classpath, comma-separated, deployed each time the service starts. An unchanged file gives no new version.
  Empty by default; the profile `utveckling` deploys all three models.

- **Simulated Systems:**

  ```yaml
  integration:
    simulated:
      systems: polisen,miljokontoret,remissinstans,natev,daedalos
  ```

  External systems without an integration yet, answered with made-up references. Empty by default, so their tasks become
  incidents; only the profile `utveckling` sets it.

- **Case Workers to Notify:**

  ```yaml
  integration:
    rtj-management:
      case-workers: user1,user2
  ```

  User ids that `rtj-notify-case-workers` notifies. Empty by default, which notifies nobody.

- **External Service URLs:**

  ```yaml
  integration:
    messaging:
      url: https://your_service_url/messaging
      connect-timeout: 5
      read-timeout: 30
    rtj-management:
      url: https://your_service_url/rtj-management
      connect-timeout: 5
      read-timeout: 30

  spring:
    security:
      oauth2:
        client:
          provider:
            messaging:
              token-uri: https://token_url
          registration:
            messaging:
              client-id: the-client-id
              client-secret: the-client-secret
  ```
- **Scheduler:**

  ```yaml
  scheduler:
    logger-worker:
      cron: "*/5 * * * * *"
  ```

### Database Initialization

The project is set up with [Flyway](https://github.com/flyway/flyway) for database migrations. Flyway is enabled by default and will populate the required schema (including the `shedlock` table used by scheduled workers) on application startup.

```yaml
spring:
  flyway:
    enabled: true
```

**Note:** The Operaton engine requires the database to use `READ_COMMITTED` transaction isolation. When sharing a MariaDB instance across services where changing the global isolation level is not possible, either set it per-session via the JDBC URL (`?sessionVariables=tx_isolation='READ-COMMITTED'`) or skip the check with:

```yaml
operaton.bpm:
  generic-properties:
    properties:
      skip-isolation-level-check: true
```

### Additional Notes

- **Application Profiles:**

  The profiles are `utveckling`, `test` and `produktion`, see [docs/MILJOER.md](../docs/MILJOER.md). Only `produktion`
  sends email and SMS to the real recipients.

- **Logging Configuration:**

  Adjust logging levels if necessary.

## License

This project is licensed under the [MIT License](LICENSE).

© 2026 Sundsvalls kommun
