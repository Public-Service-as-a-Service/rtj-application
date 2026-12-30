# Decisions needed

Behaviour that looks wrong but needs a decision before anyone changes it.

## Every deploy makes a new version

`POST /deployments` does not turn on the engine's duplicate filtering, so deploying an unchanged file still creates a
new version. Only `operaton.deploy-at-startup` filters duplicates. A pipeline that deploys every model on every run
would bump every version each time. The endpoint also takes one file, so a BPMN file and the DMN it calls cannot go out
in one deployment.

Code: `operaton-deployment/src/main/java/se/sundsvall/operaton/deployment/service/DeploymentService.java`.

## `municipalityId` is validated and then ignored

Every path takes `{municipalityId}`, but deployments, definitions, instances and topics are global. Two municipalities
on the same engine see and can delete each other's models. Decide whether the engine is shared or separated per
municipality, for example with Operaton's tenant id.

## What protects the engine's own REST API and Cockpit

dept44's security chain permits every request, so the starter's REST API and the webapps answer to anyone who
reaches the service. `application.yml` creates no admin user, so an environment
that wants one sets it itself.

Decide what each environment exposes.
