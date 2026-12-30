package se.sundsvall.operaton.apptest;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.io.IOException;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.operaton.bpm.engine.HistoryService;
import org.operaton.bpm.engine.RepositoryService;
import org.operaton.bpm.engine.RuntimeService;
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
	"scheduler.rtj-create-permit.cron=* * * * * *",
	"scheduler.rtj-create-remiss.cron=* * * * * *",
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

	private static final Duration PROCESS_TIMEOUT = Duration.ofSeconds(90);

	@Autowired
	private RepositoryService repositoryService;

	@Autowired
	private RuntimeService runtimeService;

	@Autowired
	private HistoryService historyService;

	@Autowired
	private TopicRegistry topicRegistry;

	@Autowired
	private StartupDeployment startupDeployment;

	private String errandId;
	private String errandPath;

	/** What the citizens, the police and the county board should read in what the processes send. */
	record Expected(String namn, String formelltNamn, String avsandare, String polisensEpost, String lansstyrelse) {
	}

	Expected getExpected() {
		return new Expected("Räddningstjänsten Medelpad", "Medelpads Räddningstjänstförbund", "noreply@sundsvall.se", "registrator.nord@polisen.se",
			"Länsstyrelsen i Västernorrlands län");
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
		wiremock.stubFor(post(errandPath + "/remisser").willReturn(created()));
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

	/** The first step of explosiv vara emails the police registry, whose address is in the file of the rescue service. */
	@Test
	void test04_emailToThePoliceIsRedirected() throws IOException {
		deployAllModels();

		start(EXPLOSIV_VARA);

		await().atMost(PROCESS_TIMEOUT).untilAsserted(() -> verifyStatus("AWAITING_POLICE_STATEMENT"));
		wiremock.verify(1, postRequestedFor(urlEqualTo("/api-messaging/2281/email"))
			.withRequestBody(matchingJsonPath("$.emailAddress", equalTo("mottagare@example.com")))
			.withRequestBody(matchingJsonPath("$.subject", containing("[Till %s]".formatted(getExpected().polisensEpost())))));
		wiremock.verify(0, postRequestedFor(urlEqualTo("/api-messaging/2281/email"))
			.withRequestBody(matchingJsonPath("$.emailAddress", containing("polisen"))));
		verifyEmail("Hej, %s har mottagit".formatted(getExpected().formelltNamn()));
		verifyEmail("yttrande till %s.".formatted(getExpected().formelltNamn()));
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

	@ParameterizedTest
	@CsvSource({
		"Hantera ansökan om tillstånd för brandfarlig vara, brandfarlig-vara-details, remissvar-received, 3",
		"Hantera ansökan om tillstånd för explosiv vara, explosiv-vara-details, polisyttrande-received, 4"
	})
	void test07_permitIsGrantedAfterASupplement(final String process, final String details, final String firstMessage, final int emails) throws IOException {
		deployAllModels();
		stubVerification(details, "NEEDS_SUPPLEMENT");

		start(process);
		correlate(firstMessage, Map.of());
		awaitMessage("komplettering-received");
		stubVerification(details, "NEEDS_MANUAL_REVIEW");
		correlate("komplettering-received", Map.of());
		correlate("handlaggning-klar", Map.of("beslut", "APPROVE"));

		awaitEnd("BeslutTaget");
		verifyDecision("APPROVED");
		verifyEmail(getAppeal());
		verifyEverySender(emails);
	}

	@ParameterizedTest
	@CsvSource({
		"Hantera ansökan om tillstånd för brandfarlig vara, brandfarlig-vara-details, remissvar-received, 2",
		"Hantera ansökan om tillstånd för explosiv vara, explosiv-vara-details, polisyttrande-received, 3"
	})
	void test08_permitIsRejected(final String process, final String details, final String firstMessage, final int emails) throws IOException {
		deployAllModels();
		stubVerification(details, "NEEDS_MANUAL_REVIEW");

		start(process);
		correlate(firstMessage, Map.of());
		correlate("handlaggning-klar", Map.of("beslut", "REJECT"));

		awaitEnd("Avslag");
		verifyDecision("REJECTED");
		verifyAppealInDecision();
		verifyEmail(getAppeal());
		verifyEverySender(emails);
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
			{"outcome": "%s", "decisionDescription": "Beslutstext"}""".formatted(outcome))));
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
