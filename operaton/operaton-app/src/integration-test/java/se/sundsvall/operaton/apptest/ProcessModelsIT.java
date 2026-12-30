package se.sundsvall.operaton.apptest;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.operaton.bpm.engine.HistoryService;
import org.operaton.bpm.engine.ManagementService;
import org.operaton.bpm.engine.RepositoryService;
import org.operaton.bpm.engine.RuntimeService;
import org.operaton.bpm.engine.runtime.JobQuery;
import org.operaton.bpm.model.bpmn.instance.ServiceTask;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.TestPropertySource;
import org.springframework.util.LinkedMultiValueMap;
import se.sundsvall.dept44.test.AbstractAppTest;
import se.sundsvall.dept44.test.annotation.wiremock.WireMockAppTestSuite;
import se.sundsvall.operaton.app.Application;
import se.sundsvall.operaton.deployment.service.StartupDeployment;
import se.sundsvall.operaton.workers.api.model.TopicDescription;
import se.sundsvall.operaton.workers.framework.TopicRegistry;

import static com.github.tomakehurst.wiremock.client.WireMock.containing;
import static com.github.tomakehurst.wiremock.client.WireMock.created;
import static com.github.tomakehurst.wiremock.client.WireMock.equalTo;
import static com.github.tomakehurst.wiremock.client.WireMock.get;
import static com.github.tomakehurst.wiremock.client.WireMock.matching;
import static com.github.tomakehurst.wiremock.client.WireMock.matchingJsonPath;
import static com.github.tomakehurst.wiremock.client.WireMock.noContent;
import static com.github.tomakehurst.wiremock.client.WireMock.okJson;
import static com.github.tomakehurst.wiremock.client.WireMock.patch;
import static com.github.tomakehurst.wiremock.client.WireMock.patchRequestedFor;
import static com.github.tomakehurst.wiremock.client.WireMock.post;
import static com.github.tomakehurst.wiremock.client.WireMock.postRequestedFor;
import static com.github.tomakehurst.wiremock.client.WireMock.urlEqualTo;
import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.http.HttpStatus.NO_CONTENT;
import static org.springframework.http.HttpStatus.OK;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.http.MediaType.MULTIPART_FORM_DATA;

/**
 * Runs the rescue service's process models in the real engine, with the real workers, against stubbed rtj-management
 * and
 * messaging services. rtj-management looks a process up by the name in its BPMN file, so the names are part of the
 * contract.
 */
@WireMockAppTestSuite(files = "classpath:/ProcessModelsIT/", classes = Application.class)
@TestPropertySource(properties = {
	"operaton.deploy-at-startup=bpmn/egensotning.bpmn",
	"integration.rtj-management.case-workers=handlaggare1,handlaggare2",
	"integration.simulated.systems=polisen,miljokontoret,remissinstans,natev,daedalos",
	"scheduler.polisen-request-statement.cron=* * * * * *",
	"scheduler.miljokontoret-request-consultation.cron=* * * * * *",
	"scheduler.remissinstans-send-remiss.cron=* * * * * *",
	"scheduler.miljokontoret-send-decision.cron=* * * * * *",
	"scheduler.natev-register-permit.cron=* * * * * *",
	"scheduler.natev-remove-permit.cron=* * * * * *",
	"scheduler.daedalos-register-permit.cron=* * * * * *",
	"scheduler.daedalos-remove-permit.cron=* * * * * *",
	"scheduler.rtj-check-remiss.cron=* * * * * *",
	"scheduler.rtj-create-remiss.cron=* * * * * *",
	"scheduler.rtj-remind-case-worker.cron=* * * * * *",
	"scheduler.rtj-add-note.cron=* * * * * *",
	"scheduler.rtj-add-errand-decision.cron=* * * * * *",
	"scheduler.rtj-update-errand.cron=* * * * * *",
	"scheduler.rtj-verify-brandfarlig-vara.cron=* * * * * *",
	"scheduler.rtj-verify-explosiv-vara.cron=* * * * * *",
	"scheduler.send-email.cron=* * * * * *"
})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class ProcessModelsIT extends AbstractAppTest {

	private static final String EGENSOTNING = "Hantera ansökan om egensotning";
	private static final String BRANDFARLIG_VARA = "Hantera ansökan om tillstånd för brandfarlig vara";
	private static final String EXPLOSIV_VARA = "Hantera ansökan om tillstånd för explosiv vara";

	private static final String POLICE_REMISS = "polisens-remiss";
	private static final String VALID_UNTIL = "2099-12-31";

	private static final Duration PROCESS_TIMEOUT = Duration.ofSeconds(90);

	@Autowired
	private RepositoryService repositoryService;

	@Autowired
	private RuntimeService runtimeService;

	@Autowired
	private HistoryService historyService;

	@Autowired
	private ManagementService managementService;

	@Autowired
	private TopicRegistry topicRegistry;

	@Autowired
	private StartupDeployment startupDeployment;

	private String errandId;
	private String errandPath;

	/** What the citizens and the county board should read in what the processes send. */
	record Expected(String namn, String formelltNamn, String avsandare, String lansstyrelse) {
	}

	Expected getExpected() {
		return new Expected("Räddningstjänsten Medelpad", "Medelpads Räddningstjänstförbund", "noreply@sundsvall.se", "Länsstyrelsen i Västernorrlands län");
	}

	@BeforeEach
	void stubServices() {
		errandId = UUID.randomUUID().toString();
		errandPath = "/api-rtj-management/2281/EGENSOTNING/errands/" + errandId;

		wiremock.resetAll();
		wiremock.stubFor(post("/token").willReturn(okJson("""
			{"access_token": "token", "token_type": "Bearer", "expires_in": 3600}""")));
		wiremock.stubFor(patch(urlEqualTo(errandPath)).willReturn(noContent()));
		wiremock.stubFor(post(errandPath + "/decisions").willReturn(created()));
		wiremock.stubFor(post(errandPath + "/permits").willReturn(created()));
		wiremock.stubFor(get(urlEqualTo(errandPath)).willReturn(okJson("""
			{"assignedUserId": "tilldelad"}""")));
		wiremock.stubFor(post(errandPath + "/remisser").willReturn(created().withHeader("Location", errandPath + "/remisser/" + POLICE_REMISS)));
		wiremock.stubFor(post(errandPath + "/notes").willReturn(created()));
		wiremock.stubFor(post(errandPath + "/notifications").willReturn(created()));
		wiremock.stubFor(post(errandPath + "/egensotning-details/validate-documents").willReturn(okJson("""
			{"valid": true}""")));
		wiremock.stubFor(post("/api-messaging/2281/email").willReturn(okJson("""
			{"messageId": "%s"}""".formatted(UUID.randomUUID()))));
	}

	@Test
	void test01_everyModelDeploysAndUsesOnlyRegisteredTopics() throws IOException {
		deployAllModels();

		final var registeredTopics = topicRegistry.getAll().stream().map(TopicDescription::getTopic).toList();

		for (final var name : List.of(EGENSOTNING, BRANDFARLIG_VARA, EXPLOSIV_VARA)) {
			final var definition = repositoryService.createProcessDefinitionQuery().processDefinitionName(name).latestVersion().singleResult();
			assertThat(definition).as(name).isNotNull();

			final var topics = repositoryService.getBpmnModelInstance(definition.getId()).getModelElementsByType(ServiceTask.class).stream()
				.map(ServiceTask::getOperatonTopic)
				.toList();
			assertThat(topics).as(name).isNotEmpty().allSatisfy(topic -> assertThat(topic).isIn(registeredTopics));
		}
	}

	@Test
	void test02_egensotningIsApprovedAutomatically() throws IOException {
		deployAllModels();
		stubVerification("AUTO_APPROVE");

		startEgensotning();

		awaitEnd("BeslutTaget");
		verifyDecision("APPROVED");
		verifyStatus("DECIDED");
		wiremock.verify(1, patchRequestedFor(urlEqualTo(errandPath)).withHeader("Authorization", equalTo("Bearer processmotorns-nyckel-i-testerna-1234")));
		verifyEmail("Hälsningar, %s.".formatted(getExpected().namn()));
		verifyEverySender(1);
	}

	@Test
	void test03_egensotningIsRejectedAfterManualReview() throws IOException {
		deployAllModels();
		stubVerification("NEEDS_MANUAL_REVIEW");

		startEgensotning();

		awaitMessage("manual-review-completed");
		verifyStatus("UNDER_MANUAL_REVIEW");
		for (final var caseWorker : List.of("handlaggare1", "handlaggare2")) {
			wiremock.verify(1, postRequestedFor(urlEqualTo(errandPath + "/notifications")).withRequestBody(matchingJsonPath("$.ownerId", equalTo(caseWorker))));
		}

		correlate("manual-review-completed", Map.of("manuelltGodkand", false));

		awaitEnd("Avslag");
		verifyDecision("REJECTED");
		verifyStatus("REJECTED");
		verifyAppealInDecision();
		verifyEmail("Hälsningar, %s.".formatted(getExpected().namn()));
		verifyEverySender(1);
	}

	@Test
	void test04_emailIsRedirected() throws IOException {
		deployAllModels();
		stubVerification("NEEDS_SUPPLEMENT");

		startEgensotning();

		awaitMessage("komplettering-received");
		wiremock.verify(1, postRequestedFor(urlEqualTo("/api-messaging/2281/email"))
			.withRequestBody(matchingJsonPath("$.emailAddress", equalTo("mottagare@example.com")))
			.withRequestBody(matchingJsonPath("$.subject", containing("[Till test@example.com]"))));
		verifyEverySender(1);
	}

	/**
	 * The context starts with egensotning.bpmn in operaton.deploy-at-startup, and here the service "restarts" once more.
	 */
	@Test
	void test05_startupDeploysTheModelOnceHoweverManyTimesTheServiceStarts() {
		startupDeployment.deployModels();

		assertThat(repositoryService.createDeploymentQuery().deploymentName("egensotning.bpmn").count()).isEqualTo(1);
	}

	@Test
	void test06_egensotningAsksForASupplement() throws IOException {
		deployAllModels();
		stubVerification("NEEDS_SUPPLEMENT");

		startEgensotning();

		awaitMessage("komplettering-received");
		verifyStatus("AWAITING_SUPPLEMENTATION");
		verifyEverySender(1);
	}

	/** The first contact is by phone, so the case worker is told what is missing and the applicant gets no email. */
	@ParameterizedTest
	@CsvSource({
		"Hantera ansökan om tillstånd för brandfarlig vara, brandfarlig-vara-details",
		"Hantera ansökan om tillstånd för explosiv vara, explosiv-vara-details"
	})
	void test07_theCaseWorkerIsToldWhatIsMissing(final String process, final String details) throws IOException {
		deployAllModels();
		stubVerification(details, "NEEDS_SUPPLEMENT");

		start(process);
		awaitActivity("HandlaggarenHandlagger");
		verifyReminder("Uppgifter saknas i ansökan: minst en bilaga. Ring sökanden");

		// Every supplement is checked.
		stubVerification(details, "NEEDS_MANUAL_REVIEW");
		correlate("komplettering-received", Map.of());
		await().atMost(PROCESS_TIMEOUT).untilAsserted(() -> wiremock.verify(2, postRequestedFor(urlEqualTo(errandPath + "/" + details + "/verify"))));
		awaitActivity("HandlaggarenHandlagger");
		verifyReminder("Uppgifter saknas i ansökan: minst en bilaga. Ring sökanden");

		correlate("beslut-fattat", Map.of("beviljat", false));
		awaitEnd("Avslutat");
		verifyTheDecisionIsLeftToTheCaseWorker();
		verifyEverySender(0);
	}

	@Test
	void test08_thePoliceAreNotifiedAtOnceAboutExplosives() throws IOException {
		deployAllModels();
		stubVerification("explosiv-vara-details", "NEEDS_MANUAL_REVIEW");

		start(EXPLOSIV_VARA);

		await().atMost(PROCESS_TIMEOUT).untilAsserted(() -> verifyNoteContains("Remissen till Polismyndigheten ("));
		verifyNoteContains("Svar senast %s. Referens: SIMULERAD-POLISEN-".formatted(LocalDate.now().plusDays(21)));
		wiremock.verify(1, postRequestedFor(urlEqualTo(errandPath + "/remisser"))
			.withRequestBody(matchingJsonPath("$.instans", equalTo("POLIS")))
			.withRequestBody(matchingJsonPath("$.dueAt", equalTo(LocalDate.now().plusDays(21).toString()))));
		verifyStatus("AWAITING_POLICE_STATEMENT");

		stubRemiss(POLICE_REMISS, "SENT");
		fireTimer("SvarSenast");
		awaitReminder("skulle ha besvarats senast %s.".formatted(LocalDate.now().plusDays(21)));
	}

	@Test
	void test09_remisserAreSentAndWatchedOneByOne() throws IOException {
		deployAllModels();
		stubVerification("brandfarlig-vara-details", "NEEDS_MANUAL_REVIEW");

		start(BRANDFARLIG_VARA);
		// At the same time, so that one would get the other's recipient if they shared variables.
		sendRemiss("POLIS", "Polisen i norr", "2098-01-01");
		sendRemiss("MILJOKONTOR", "Miljökontoret i söder", "2098-01-02");
		sendRemiss("LANSSTYRELSE", "Länsstyrelsen i öster", "2098-01-03");
		await().atMost(PROCESS_TIMEOUT).untilAsserted(() -> {
			verifyNoteContains("Remissen till Polisen i norr är simulerad och inget har skickats. Svar senast 2098-01-01. Referens: SIMULERAD-POLISEN-");
			verifyNoteContains("Remissen till Miljökontoret i söder är simulerad och inget har skickats. Svar senast 2098-01-02. Referens: SIMULERAD-MILJOKONTORET-");
			verifyNoteContains("Remissen till Länsstyrelsen i öster är simulerad och inget har skickats. Svar senast 2098-01-03. Referens: SIMULERAD-REMISSINSTANS-");
		});

		// The case workers' view reads this line to tell which remiss has really been sent.
		verifyNoteContains("#tillstand {\"typ\":\"REMISS_UTSKICK\",\"remissId\":\"remiss-POLIS\",\"referens\":\"SIMULERAD-POLISEN-");

		stubRemiss("remiss-POLIS", "RESPONDED");
		stubRemiss("remiss-MILJOKONTOR", "SENT");
		stubRemiss("remiss-LANSSTYRELSE", "RESPONDED");
		await().atMost(PROCESS_TIMEOUT).until(() -> timers("SvarSenast").count() == 3);
		timers("SvarSenast").list().forEach(job -> managementService.executeJob(job.getId()));

		awaitReminder("Remissen till Miljökontoret i söder skulle ha besvarats senast 2098-01-02. Remissen är simulerad och inget har skickats, så kontakta inte mottagaren.");
		await().atMost(PROCESS_TIMEOUT).until(() -> runtimeService.createExecutionQuery().processInstanceBusinessKey(errandId).activityId("KontrolleraRemiss").count() == 0);
		verifyReminders(1);
		verifyTheDecisionIsLeftToTheCaseWorker();
	}

	@Test
	void test10_theFirstCheckIsWatchedForThreeWeeks() throws IOException {
		startBrandfarligVara();
		assertThat(timers("ForstaKontrollensTid").singleResult().getDuedate())
			.isCloseTo(Instant.now().plus(Duration.ofDays(21)), Duration.ofHours(2).toMillis());

		fireTimer("ForstaKontrollensTid");

		awaitReminder("Tre veckor har gått sedan ansökan kom in.");
	}

	@ParameterizedTest
	@CsvSource({
		"komplettering-begard, ''", "handlaggningstid-satt, 2098-06-01"
	})
	void test11_noReminderWhenTheFirstCheckIsDone(final String message, final String deadline) throws IOException {
		startBrandfarligVara();
		correlate(message, Map.of("forstaKontrollKlar", true, "fristDatum", deadline, "paminnelseDatum", "2098-05-18"));

		fireTimer("ForstaKontrollensTid");

		awaitTimers("ForstaKontrollensTid", 0);
		verifyReminders(0);
	}

	@Test
	void test12_onlyTheDeadlineThatStillAppliesGivesAReminder() throws IOException {
		startBrandfarligVara();
		correlate("handlaggningstid-satt", Map.of("forstaKontrollKlar", true, "fristDatum", "2098-06-01", "paminnelseDatum", "2098-05-18"));
		correlate("handlaggningstid-satt", Map.of("forstaKontrollKlar", true, "fristDatum", "2098-09-01", "paminnelseDatum", "2098-08-18"));

		awaitTimers("PaminnelseDags", 2);
		timers("PaminnelseDags").orderByJobDuedate().asc().list().forEach(job -> managementService.executeJob(job.getId()));

		awaitReminder("Beslut ska fattas senast 2098-09-01.");
		verifyReminders(1);

		// A new request for a supplement voids the deadline.
		correlate("handlaggningstid-satt", Map.of("forstaKontrollKlar", true, "fristDatum", "2098-12-01", "paminnelseDatum", "2098-11-17"));
		correlate("komplettering-begard", Map.of("forstaKontrollKlar", true, "fristDatum", ""));
		fireTimer("PaminnelseDags");
		awaitTimers("PaminnelseDags", 0);
		verifyReminders(1);
	}

	@Test
	void test13_theExplosivesPermitIsRegisteredAndRemovedWhenRevoked() throws IOException {
		deployAllModels();
		stubVerification("explosiv-vara-details", "NEEDS_MANUAL_REVIEW");

		start(EXPLOSIV_VARA);
		correlate("beslut-fattat", Map.of("beviljat", true, "giltigtTill", VALID_UNTIL, "kopiaTill", "Miljökontoret i söder"));

		awaitMessage("tillstand-aterkallat");
		wiremock.verify(1, postRequestedFor(urlEqualTo(errandPath + "/notes")).withRequestBody(matchingJsonPath("$.body",
			matching("(?s)#tillstand \\{\"typ\":\"NATEV\",\"referens\":\"SIMULERAD-NATEV-[0-9a-f]{8}\",\"datum\":\"%s\"}\\nTillståndet och godkända personer .*".formatted(LocalDate.now())))));
		verifyNoteContains("registrerade i DAEDALOS. Gäller till 2099-12-31. Referens: SIMULERAD-DAEDALOS-");
		verifyNoteContains("Kopia av beslutet till Miljökontoret i söder är simulerad och inget har skickats. Referens: SIMULERAD-MILJOKONTORET-");

		correlate("tillstand-aterkallat", Map.of());

		awaitEnd("AterkallelsenRegistrerad");
		verifyNoteContains("Tillståndet är återkallat och borttaget ur NATEV och DAEDALOS.");
		assertThat(historyService.createHistoricActivityInstanceQuery().processInstanceId(getInstance()).activityId("TaBortUrNatev").finished().count()).isEqualTo(1);
		assertThat(historyService.createHistoricActivityInstanceQuery().processInstanceId(getInstance()).activityId("TaBortUrDaedalos").finished().count()).isEqualTo(1);
		verifyTheDecisionIsLeftToTheCaseWorker();
	}

	@Test
	void test14_theProcessEndsWhenThePermitExpires() throws IOException {
		startBrandfarligVara();
		correlate("beslut-fattat", Map.of("beviljat", true, "giltigtTill", VALID_UNTIL, "kopiaTill", ""));

		fireTimer("TillstandLoptUt");

		awaitEnd("GiltighetstidenSlut");
		verifyNotes(1);
		verifyNoteContains("registrerade i DAEDALOS. Gäller till 2099-12-31.");
	}

	/** The case worker may decide on what there is, although remisser and deadlines are still being watched. */
	@ParameterizedTest
	@CsvSource({
		"Hantera ansökan om tillstånd för brandfarlig vara, brandfarlig-vara-details",
		"Hantera ansökan om tillstånd för explosiv vara, explosiv-vara-details"
	})
	void test15_aDecisionEndsEverythingThatIsWatched(final String process, final String details) throws IOException {
		deployAllModels();
		stubVerification(details, "NEEDS_SUPPLEMENT");

		start(process);
		sendRemiss("MILJOKONTOR", "Miljökontoret i söder", "2098-01-02");
		correlate("handlaggningstid-satt", Map.of("forstaKontrollKlar", true, "fristDatum", "2098-06-01", "paminnelseDatum", "2098-05-18"));
		awaitActivity("HandlaggarenHandlagger");
		correlate("beslut-fattat", Map.of("beviljat", false));

		awaitEnd("Avslutat");
	}

	private void startBrandfarligVara() throws IOException {
		deployAllModels();
		stubVerification("brandfarlig-vara-details", "NEEDS_MANUAL_REVIEW");
		start(BRANDFARLIG_VARA);
		awaitActivity("HandlaggarenHandlagger");
	}

	private String getInstance() {
		return historyService.createHistoricProcessInstanceQuery().processInstanceBusinessKey(errandId).singleResult().getId();
	}

	private JobQuery timers(final String activityId) {
		return managementService.createJobQuery().processInstanceId(getInstance()).activityId(activityId).timers();
	}

	private void awaitTimers(final String activityId, final int count) {
		await().atMost(PROCESS_TIMEOUT).until(() -> timers(activityId).count() == count);
	}

	private void fireTimer(final String activityId) {
		awaitTimers(activityId, 1);
		managementService.executeJob(timers(activityId).singleResult().getId());
	}

	private void stubRemiss(final String remissId, final String status) {
		wiremock.stubFor(get(urlEqualTo(errandPath + "/remisser/" + remissId)).willReturn(okJson("""
			{"id": "%s", "status": "%s"}""".formatted(remissId, status))));
	}

	private void awaitReminder(final String text) {
		await().atMost(PROCESS_TIMEOUT).untilAsserted(() -> verifyReminder(text));
	}

	private void verifyReminder(final String text) {
		verifyNoteContains(text);
		wiremock.verify(1, postRequestedFor(urlEqualTo(errandPath + "/notifications"))
			.withRequestBody(matchingJsonPath("$.ownerId", equalTo("tilldelad")))
			.withRequestBody(matchingJsonPath("$.description", containing(text))));
	}

	private void verifyReminders(final int reminders) {
		wiremock.verify(reminders, postRequestedFor(urlEqualTo(errandPath + "/notifications")));
	}

	private void sendRemiss(final String instans, final String recipient, final String dueAt) {
		correlate("remiss-skickad", Map.of("instans", instans, "recipient", recipient, "dueAt", dueAt, "remissId", "remiss-" + instans));
	}

	private void awaitActivity(final String activityId) {
		await().atMost(PROCESS_TIMEOUT).until(() -> runtimeService.createExecutionQuery()
			.processInstanceBusinessKey(errandId).activityId(activityId).count() == 1);
	}

	private void verifyNoteContains(final String text) {
		wiremock.verify(1, postRequestedFor(urlEqualTo(errandPath + "/notes"))
			.withRequestBody(matchingJsonPath("$.author", equalTo("Processmotorn")))
			.withRequestBody(matchingJsonPath("$.body", containing(text))));
	}

	private void verifyNotes(final int notes) {
		wiremock.verify(notes, postRequestedFor(urlEqualTo(errandPath + "/notes")));
	}

	/** The case workers' view records these. The process would do it a second time. */
	private void verifyTheDecisionIsLeftToTheCaseWorker() {
		for (final var path : List.of("/decisions", "/permits")) {
			wiremock.verify(0, postRequestedFor(urlEqualTo(errandPath + path)));
		}
		wiremock.verify(0, patchRequestedFor(urlEqualTo(errandPath)).withRequestBody(matchingJsonPath("$.status", matching("DECIDED|REJECTED"))));
	}

	private void deployAllModels() throws IOException {
		for (final var model : List.of("egensotning", "brandfarlig-vara", "explosiv-vara")) {
			final var body = new LinkedMultiValueMap<String, Object>();
			body.add("file", new ClassPathResource("bpmn/%s.bpmn".formatted(model)));
			final var headers = new HttpHeaders();
			headers.setContentType(MULTIPART_FORM_DATA);
			final var response = restTemplate.postForEntity("/2281/deployments?name=" + model, new HttpEntity<>(body, headers), String.class);
			assertThat(response.getStatusCode()).as(model).isEqualTo(OK);
		}
	}

	private void stubVerification(final String outcome) {
		stubVerification("egensotning-details", outcome);
	}

	private void stubVerification(final String details, final String outcome) {
		wiremock.stubFor(post(errandPath + "/" + details + "/verify").willReturn(okJson("""
			{"outcome": "%s", "decisionDescription": "Beslutstext", "supplementReason": "minst en bilaga"}""".formatted(outcome))));
	}

	/** The same calls, in the same order, as rtj-management makes when an application is submitted. */
	private void startEgensotning() {
		start(EGENSOTNING);
	}

	private void start(final String name) {
		final var definitions = restTemplate.getForObject("/2281/process-definitions?name={name}", ProcessDefinitions.class, name);
		assertThat(definitions.processDefinitions()).hasSize(1);

		final var response = restTemplate.postForEntity("/2281/process-instances", json(Map.of(
			"processDefinitionKey", definitions.processDefinitions().getFirst().key(),
			"businessKey", errandId,
			"variables", Map.of(
				"errandId", errandId,
				"municipalityId", "2281",
				"namespace", "EGENSOTNING",
				"applicantEmail", "test@example.com",
				"lansstyrelse", getExpected().lansstyrelse()))), String.class);
		assertThat(response.getStatusCode()).isEqualTo(OK);
	}

	private static HttpEntity<Map<String, Object>> json(final Map<String, Object> body) {
		final var headers = new HttpHeaders();
		headers.setContentType(APPLICATION_JSON);
		return new HttpEntity<>(body, headers);
	}

	private void awaitMessage(final String messageName) {
		await().atMost(PROCESS_TIMEOUT).until(() -> runtimeService.createExecutionQuery()
			.processInstanceBusinessKey(errandId).messageEventSubscriptionName(messageName).count() == 1);
	}

	private void correlate(final String messageName, final Map<String, Object> variables) {
		awaitMessage(messageName);
		final var correlation = restTemplate.postForEntity("/2281/message", json(Map.of(
			"messageName", messageName,
			"businessKey", errandId,
			"processVariables", variables)), Void.class);
		assertThat(correlation.getStatusCode()).isEqualTo(NO_CONTENT);
	}

	private String getAppeal() {
		return "överklagas skriftligt till %s inom tre (3) veckor från delgivning; överklagandet skickas till %s.".formatted(getExpected().lansstyrelse(), getExpected().formelltNamn());
	}

	private void verifyAppealInDecision() {
		wiremock.verify(1, postRequestedFor(urlEqualTo(errandPath + "/decisions")).withRequestBody(matchingJsonPath("$.description", containing(getAppeal()))));
	}

	private void verifyEmail(final String text) {
		wiremock.verify(1, postRequestedFor(urlEqualTo("/api-messaging/2281/email")).withRequestBody(matchingJsonPath("$.message", containing(text))));
	}

	private void verifyEverySender(final int emails) {
		wiremock.verify(emails, postRequestedFor(urlEqualTo("/api-messaging/2281/email")));
		wiremock.verify(emails, postRequestedFor(urlEqualTo("/api-messaging/2281/email"))
			.withRequestBody(matchingJsonPath("$.sender.name", equalTo(getExpected().namn())))
			.withRequestBody(matchingJsonPath("$.sender.address", equalTo(getExpected().avsandare()))));
	}

	private void awaitEnd(final String endEventId) {
		await().atMost(PROCESS_TIMEOUT).untilAsserted(() -> assertThat(historyService.createHistoricProcessInstanceQuery()
			.processInstanceBusinessKey(errandId).finished().singleResult())
			.isNotNull()
			.satisfies(instance -> assertThat(instance.getEndActivityId()).isEqualTo(endEventId)));
	}

	private void verifyDecision(final String value) {
		wiremock.verify(1, postRequestedFor(urlEqualTo(errandPath + "/decisions")).withRequestBody(matchingJsonPath("$.value", equalTo(value))));
	}

	private void verifyStatus(final String status) {
		wiremock.verify(1, patchRequestedFor(urlEqualTo(errandPath)).withRequestBody(matchingJsonPath("$.status", equalTo(status))));
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	private record ProcessDefinitions(List<ProcessDefinition> processDefinitions) {
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	private record ProcessDefinition(String key) {
	}
}
