# RtjManagement

The errand service in [`rtj-management`](../../../rtj-management/). Owns the errands the processes work on.

## Used by

Every `rtj-*` worker in `operaton-workers-rtjmanagement`. See [architecture.md](../architecture.md).

## Calls

All paths are under `/{municipalityId}/{namespace}/errands/{errandId}`.

|                      Call                      |                Worker                |
|------------------------------------------------|--------------------------------------|
| `PATCH` on the errand                          | `rtj-update-errand`                  |
| `POST /decisions`                              | `rtj-add-errand-decision`            |
| `POST /notes`                                  | `rtj-add-note`                       |
| `POST /notifications`                          | `rtj-notify-case-workers`            |
| `POST /egensotning-details/verify`             | `rtj-verify-egensotning`             |
| `POST /egensotning-details/validate-documents` | `rtj-validate-egensotning-documents` |
| `POST /brandfarlig-vara-details/verify`        | `rtj-verify-brandfarlig-vara`        |
| `POST /explosiv-vara-details/verify`           | `rtj-verify-explosiv-vara`           |
| `POST /permits`                                | `rtj-create-permit`                  |
| `POST /permits/revoke`                         | `rtj-revoke-permit`                  |
| `POST /remisser`                               | `rtj-create-remiss`                  |

## Authentication

The service key `NYCKEL_PROCESSMOTOR` in `Authorization: Bearer`. rtj-management answers 401 without it. See
[MILJOER.md](../../../docs/MILJOER.md).

## Code and configuration

- Client: `operaton-workers-rtjmanagement/src/main/java/se/sundsvall/operaton/workers/rtjmanagement/`, models generated
  from `operaton-workers-rtjmanagement/src/main/resources/integrations/api-rtjmanagement.yml`.
- Configuration: `integration.rtj-management` in `application.yml`.

## Behaviour worth knowing

- A notification that fails is logged and skipped. The errand still goes on to manual review.
- rtj-management answers 409 when a status change breaks the errand type's rules. The task is then retried and becomes
  an incident.
- The workers only change errands that rtj-management has created. None of them creates an errand.

