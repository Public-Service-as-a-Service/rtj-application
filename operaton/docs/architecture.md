# Architecture

api-service-operaton runs an embedded Operaton BPMN and DMN engine for the rescue service. Clients
deploy process and decision models at runtime, start and steer process instances, and evaluate decisions through a
REST API. The service tasks in those models are external tasks, and the workers that serve them run in this service
too, calling rtj-management and Messaging.

rtj-management starts the processes and correlates messages to them. In the prototype (`docker-compose.yml`) the
calls pass through `mockgw/`, which forwards them to this service.

## Modules

|              Module              |                                                                        Role                                                                        |
|----------------------------------|----------------------------------------------------------------------------------------------------------------------------------------------------|
| `operaton-app`                   | The Spring Boot application. Pulls in every other module, holds `application.yml`, the Flyway migrations and the integration tests                 |
| `operaton-core`                  | The engine (`operaton-bpm-spring-boot-starter-rest`), the optional CORS configuration and the rescue service's settings (`forbund`)                |
| `operaton-deployment`            | `/deployments`: upload, list and delete BPMN and DMN files                                                                                         |
| `operaton-process`               | `/process-definitions`, `/process-instances`, `/message`                                                                                           |
| `operaton-decision`              | `/decision-definitions`: read and evaluate DMN decisions                                                                                           |
| `operaton-workers`               | The worker framework (`AbstractTopicWorker`, `@TopicWorker`, `TopicRegistry`), the topic catalog at `/topics` and the example `log-message` worker |
| `operaton-workers-<integration>` | One module per external system: its Feign client, its configuration and the workers that call it. See [integrations/](integrations/)               |
| `operaton-workers-simulated`     | Stand-ins for the systems that have no integration yet. See [integrations/simulated.md](integrations/simulated.md)                                 |
| `operaton-webapp`                | Operaton Cockpit, Tasklist and Admin (`operaton-bpm-spring-boot-starter-webapp`). Leave the dependency out of `operaton-app` to run without them   |

Each module registers itself through `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`
and a `*AutoConfiguration` class that component-scans its own package.

## Cross-cutting rules

- **Every path is scoped by `{municipalityId}`, but the engine is shared.** The id is validated and then not used.
  Deployments, definitions and instances are global to the engine.
- **Service tasks are external tasks.** A model names a topic, and the worker for that topic polls the engine for it.
  The only Java a model calls is the bean `forbund`, in expressions.
- **The models are shared by every rescue service.** What differs between them is read from the bean `forbund`
  (`operaton-core/src/main/java/se/sundsvall/operaton/core/forbund/Forbund.java`), for example `${forbund.namn()}`. Its
  values come from the file in [`forbund/`](../../forbund/) that `FORBUND` names. They are read when a step starts, so a
  changed value reaches running instances too. `ProcessModelsTest` fails when a model holds a value of its own.
- **The county board comes with the process.** rtj-management works it out from the property and sends it as the
  variable `lansstyrelse`. An instance without it gets the only county board in the file. When there are several, the
  text names none.
- **A topic has exactly one worker.** `TopicRegistry` fails startup when two `@TopicWorker` beans declare the same
  topic.
- **A failed task is retried, then becomes an incident.** `AbstractTopicWorker` gives a task 5 attempts, waiting
  15 seconds after the first failure and doubling up to 5 minutes, which rides out about 4 minutes of downtime. After
  the last attempt the engine raises an incident and the instance shows up in Cockpit. A `NonRetryableTaskException`
  skips the retries and becomes an incident at once. A missing or wrongly typed required variable throws one.
- **A message is tried again when it collides.** A worker that completes a step in the same instance makes the engine
  reject the message. `MessageService` retries it for about 5 seconds.
- **A string variable holds at most 4000 characters.** The engine stores it in a `varchar(4000)` column. A longer
  value fails with the variable's name instead of a persistence error: `AbstractTopicWorker` checks a worker's output,
  and `VariableSizeGuardPlugin` in `operaton-app` checks every other write. Keep large data in the service that owns
  it and carry a reference.
- **Named variables leave no history.** `SensitiveVariableHistoryPlugin` in `operaton-app` keeps the variables listed
  in `operaton.history.suppressed-variables` out of the engine's history tables, which nothing prunes.
- **Request and response bodies are never logged.** `PayloadLoggerSilencer` in `operaton-app` turns dept44's payload
  logger off, since the workers carry personal data.
- **The engine requires `READ_COMMITTED`.** The service does not set it. See Database Initialization in `README.md`.

## Endpoints

All paths are under `/{municipalityId}`.

|                                              Endpoint                                               |                                         Engine call                                         |
|-----------------------------------------------------------------------------------------------------|---------------------------------------------------------------------------------------------|
| `POST /deployments`                                                                                 | `RepositoryService.createDeployment`, one file per deployment                               |
| `GET /deployments`, `DELETE /deployments/{id}`                                                      | Deployment query, `deleteDeployment` (`cascade=true` also deletes running instances)        |
| `GET /process-definitions`, `GET /process-definitions/{id}`, `GET /process-definitions/{id}/xml`    | Latest version of each definition, one definition, its BPMN XML                             |
| `POST /process-instances`                                                                           | `RuntimeService.startProcessInstanceByKey` with business key and variables                  |
| `GET /process-instances`, `GET /process-instances/{id}`                                             | Active instances, one instance                                                              |
| `POST /process-instances/{id}/variables`                                                            | `setVariables` and `removeVariables`                                                        |
| `POST /message`                                                                                     | Message correlation by name and business key to every waiting instance. 404 when none waits |
| `GET /decision-definitions`, `GET /decision-definitions/{id}`, `GET /decision-definitions/{id}/xml` | Latest version of each decision, one decision, its DMN XML                                  |
| `POST /decision-definitions/evaluate`                                                               | `DecisionService.evaluateDecisionByKey` on the latest version                               |
| `GET /topics`, `GET /topics/{topic}`, `GET /topics/templates`                                       | `TopicRegistry`: the worker catalog, and the same as bpmn-js element templates              |

The starter also serves Operaton's own REST API (`/engine-rest`) and, with `operaton-webapp`, Cockpit (`/operaton/app`).

Every path, those included, answers 401 without a service key in `Authorization: Bearer`. The accepted keys are
`NYCKEL_ARENDETJANST` (rtj-management) and, when set, `NYCKEL_MODELLERARE` (the process modeler). A browser sends no key,
so Cockpit cannot be opened directly in a browser.

## Worker topics

`GET /{municipalityId}/topics` lists the input and output variables of each topic.

|                           Topic                           |                      Calls                      |                                  Does                                  |
|-----------------------------------------------------------|-------------------------------------------------|------------------------------------------------------------------------|
| `log-message`                                             | Nothing                                         | Logs a variable. Example worker                                        |
| `send-email`, `send-sms`                                  | [Messaging](integrations/messaging.md)          | Sends an email or SMS                                                  |
| `rtj-verify-egensotning`                                  | [RtjManagement](integrations/rtj-management.md) | Runs the automated egensotning checks and writes the routing outcome   |
| `rtj-validate-egensotning-documents`                      | [RtjManagement](integrations/rtj-management.md) | Has the egensotning attachments validated with Eneo                    |
| `rtj-verify-brandfarlig-vara`, `rtj-verify-explosiv-vara` | [RtjManagement](integrations/rtj-management.md) | Checks that the application is complete and writes the routing outcome |
| `rtj-update-errand`                                       | [RtjManagement](integrations/rtj-management.md) | Updates the errand, usually its status                                 |
| `rtj-add-errand-decision`                                 | [RtjManagement](integrations/rtj-management.md) | Records a decision on the errand                                       |
| `rtj-notify-case-workers`                                 | [RtjManagement](integrations/rtj-management.md) | Notifies the configured case workers about the errand                  |
| `rtj-create-remiss`                                       | [RtjManagement](integrations/rtj-management.md) | Records a remiss on the errand, with a last day to answer              |
| `rtj-check-remiss`                                        | [RtjManagement](integrations/rtj-management.md) | Checks whether a remiss has been answered                              |
| `rtj-remind-case-worker`                                  | [RtjManagement](integrations/rtj-management.md) | Reminds the errand's case worker with a note and a notification        |
| `rtj-add-note`                                            | [RtjManagement](integrations/rtj-management.md) | Adds a note to the errand's history                                    |
| `rtj-create-permit`, `rtj-revoke-permit`                  | [RtjManagement](integrations/rtj-management.md) | Issues a permit, or revokes the active permits on the errand           |
| `polisen-request-statement`                               | [Simulated](integrations/simulated.md)          | Asks the police for a statement                                        |
| `miljokontoret-request-consultation`                      | [Simulated](integrations/simulated.md)          | Consults the environmental office                                      |
| `remissinstans-send-remiss`                               | [Simulated](integrations/simulated.md)          | Sends a remiss to any other authority                                  |
| `natev-register-permit`                                   | [Simulated](integrations/simulated.md)          | Registers a permit in the national register of explosives permits      |
| `natev-remove-permit`                                     | [Simulated](integrations/simulated.md)          | Removes a revoked permit from that register                            |
| `daedalos-register-permit`, `daedalos-remove-permit`      | [Simulated](integrations/simulated.md)          | Registers a permit in the operations system, or removes a revoked one  |
| `miljokontoret-send-decision`                             | [Simulated](integrations/simulated.md)          | Sends a copy of a granted permit to the environmental office           |

### Adding a worker

1. Put it in the module of the system it calls, or in a new `operaton-workers-<integration>` module added to
   `operaton-app/pom.xml`.
2. Extend `AbstractTopicWorker` and implement `handle`, which returns the output variables.
3. Annotate the class with `@TopicWorker` (topic, description, input and output variables) and `@Component`.
4. Call `processTasks()` from a method annotated with `@Dept44Scheduled`, with the cron read from
   `scheduler.<topic>.cron`.

Each worker fetches up to 10 tasks per run and locks them for 60 seconds. ShedLock, through `@Dept44Scheduled`, keeps
two instances of the service from polling the same topic at once.

## Who drives the permit processes

The case worker drives brandfarlig vara and explosiv vara in `web/`, in any order, and the process follows. `web/` records
the decision, the permit, the documents and the emails about them, so the models must not do it a second time.

|         Message          |                      Sent when                       |                                                     The process                                                     |
|--------------------------|------------------------------------------------------|---------------------------------------------------------------------------------------------------------------------|
| `komplettering-received` | The applicant has sent in a supplement               | Verifies the application again                                                                                      |
| `komplettering-begard`   | The case worker has asked for a supplement           | Notes that the first check is done, and that an earlier deadline no longer applies                                  |
| `handlaggningstid-satt`  | The application is complete, or the time is extended | Watches the new deadline and reminds the case worker two weeks before                                               |
| `remiss-skickad`         | The case worker has sent a remiss                    | Sends it to the recipient's system, notes the reference and watches the last day to answer. Several can run at once |
| `beslut-fattat`          | The decision is recorded in `web/`                   | Stops whatever it is doing. A granted permit is registered, and the process then waits until the permit expires     |
| `tillstand-aterkallat`   | The permit is revoked in `web/`                      | Removes the permit from the registers and ends                                                                      |

The process does three things without a message: it notifies the police when an application for explosiv vara comes in,
asks the case worker to phone the applicant when something is missing, and reminds the case worker when the first check
is not done within three weeks.

`mockgw` tries a message again for 15 seconds while the process is not waiting for it, and the case worker waits that
long. A message must therefore be caught on the edge of the handling, whatever goes on inside it.

A message sets its variables on the whole instance, so the remiss subprocess takes its own copies when it starts.

## Deploying models

The rescue service's models are in `operaton-app/src/main/resources/bpmn/`:

|          File           |                   Process name                    |
|-------------------------|---------------------------------------------------|
| `egensotning.bpmn`      | Hantera ansökan om egensotning                    |
| `brandfarlig-vara.bpmn` | Hantera ansökan om tillstånd för brandfarlig vara |
| `explosiv-vara.bpmn`    | Hantera ansökan om tillstånd för explosiv vara    |

rtj-management looks a process up by its name, so a renamed process no longer starts. `ProcessModelsIT` deploys the
three models and runs them through the engine, once for each of two rescue services.

`StartupDeployment` deploys the models listed in `operaton.deploy-at-startup`. Only the profile `utveckling` lists
any, all three. An unchanged file gives no new version. Other models reach the engine through
`POST /{municipalityId}/deployments`, or from the modeler in [`operaton-modeler`](../../operaton-modeler/).
A model changed in the modeler must be saved back to its file here, or the next deployment from the file undoes it.

- Deploying a file whose process or decision key already exists creates a new version. New instances start on the
  latest version and running instances stay on theirs until someone migrates them.
- The deployment name matters to tooling that looks deployments up by name, not to the engine.
- Deleting a decision from a DMN file and deploying the file again does not remove it from the engine. The
  older deployment still holds it, and it stays the latest version of that key.

