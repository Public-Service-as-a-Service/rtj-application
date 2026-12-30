# Simulated systems

Stand-ins for the external systems that the permit processes need and that have no integration yet.

## Used by

The models `brandfarlig-vara.bpmn` and `explosiv-vara.bpmn`. See [architecture.md](../architecture.md).

|     System      |                Topic                 |              Stands in for              |
|-----------------|--------------------------------------|-----------------------------------------|
| `polisen`       | `polisen-request-statement`          | The police, statements on suitability   |
| `miljokontoret` | `miljokontoret-request-consultation` | The municipality's environmental office |
| `miljokontoret` | `miljokontoret-send-decision`        | The same office, copies of decisions    |
| `remissinstans` | `remissinstans-send-remiss`          | Every other authority                   |
| `natev`         | `natev-register-permit`              | The national explosives permit register |
| `natev`         | `natev-remove-permit`                | The same register, revoked permits      |
| `daedalos`      | `daedalos-register-permit`           | The rescue service's operations system  |
| `daedalos`      | `daedalos-remove-permit`             | The same system, revoked permits        |

## Calls

None. Each worker checks its input and answers with `referens`, such as `SIMULERAD-NATEV-1a2b3c4d`, and `datum`.

The prefix `SIMULERAD-` decides what the models and `web/` say about a remiss: simulated, or sent. A real worker must
never answer with it.

## Code and configuration

- Workers: `operaton-workers-simulated/src/main/java/se/sundsvall/operaton/workers/simulated/`.
- Configuration: `integration.simulated.systems`, the systems that are simulated. Only the profile `utveckling` sets it.

## Replacing one

1. Write a worker for the real system on the same topic, with the same input and output variables.
2. Delete the simulated worker. Two workers on one topic stop the startup.
3. Remove the system from `integration.simulated.systems`.

The models stay as they are.

## Behaviour worth knowing

- A system that is not listed gives an incident at once, never a made-up reference.
- The answer from an authority is not part of the process. The case worker registers it in `web/`.

