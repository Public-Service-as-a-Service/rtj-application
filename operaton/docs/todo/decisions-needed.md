# Decisions needed

Behaviour that looks wrong but needs a decision before anyone changes it.

## Models that wait for messages nobody sends

The brandfarlig-vara and explosiv-vara processes wait for `remissvar-received`, `polisyttrande-received`,
`handlaggning-klar` and `inspektion-genomford`. Nothing in `web/` sends them, so those processes stop at the first wait.
The case workers' view changes the errand directly instead. Decide which of the two drives the handling before
`mockgw/` forwards those processes to this engine.

## The explosiv-vara process emails the police

Its first step sends an email to the police registry in `polisensEpost`, a real address for Medelpad. Only the profile
`produktion` delivers it there. Confirm the address with the police before the process is deployed in production.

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
