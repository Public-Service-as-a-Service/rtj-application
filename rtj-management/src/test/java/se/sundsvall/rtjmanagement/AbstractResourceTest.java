package se.sundsvall.rtjmanagement;

import jakarta.persistence.EntityManagerFactory;
import javax.sql.DataSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webtestclient.autoconfigure.AutoConfigureWebTestClient;
import org.springframework.boot.webtestclient.autoconfigure.WebTestClientBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.FilterType;
import org.springframework.http.HttpHeaders;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.reactive.server.WebTestClient;
import org.springframework.web.bind.annotation.RestController;
import se.sundsvall.rtjmanagement.attachments.service.AttachmentService;
import se.sundsvall.rtjmanagement.conversation.service.MessageService;
import se.sundsvall.rtjmanagement.core.service.ErrandService;
import se.sundsvall.rtjmanagement.decisions.service.DecisionService;
import se.sundsvall.rtjmanagement.documents.service.DocumentService;
import se.sundsvall.rtjmanagement.meddelanden.service.MeddelandeService;
import se.sundsvall.rtjmanagement.metadata.service.MetadataService;
import se.sundsvall.rtjmanagement.namespaceconfig.service.NamespaceConfigService;
import se.sundsvall.rtjmanagement.notes.service.NoteService;
import se.sundsvall.rtjmanagement.notifications.service.NotificationService;
import se.sundsvall.rtjmanagement.operaton.service.ProcessService;
import se.sundsvall.rtjmanagement.permit.service.PermitService;
import se.sundsvall.rtjmanagement.remiss.service.RemissService;
import se.sundsvall.rtjmanagement.stakeholders.service.StakeholderService;
import se.sundsvall.rtjmanagement.statistics.service.StatisticsService;
import se.sundsvall.rtjmanagement.statushistory.service.StatusHistoryService;
import se.sundsvall.rtjmanagement.types.brandfarligvara.application.service.BrandfarligVaraApplicationService;
import se.sundsvall.rtjmanagement.types.brandfarligvara.details.service.BrandfarligVaraDetailsService;
import se.sundsvall.rtjmanagement.types.brandfarligvara.details.service.BrandfarligVaraVerificationService;
import se.sundsvall.rtjmanagement.types.brandfarligvara.hazardousgoods.service.HazardousGoodsService;
import se.sundsvall.rtjmanagement.types.egensotning.application.service.EgensotningApplicationService;
import se.sundsvall.rtjmanagement.types.egensotning.details.service.EgensotningDetailsService;
import se.sundsvall.rtjmanagement.types.egensotning.details.service.EgensotningDocumentValidationService;
import se.sundsvall.rtjmanagement.types.egensotning.details.service.EgensotningRevocationService;
import se.sundsvall.rtjmanagement.types.egensotning.details.service.EgensotningVerificationService;
import se.sundsvall.rtjmanagement.types.egensotning.sotningsobjekt.service.SotningsobjektService;
import se.sundsvall.rtjmanagement.types.explosivvara.application.service.ExplosivVaraApplicationService;
import se.sundsvall.rtjmanagement.types.explosivvara.details.service.ExplosivVaraDetailsService;
import se.sundsvall.rtjmanagement.types.explosivvara.details.service.ExplosivVaraVerificationService;
import se.sundsvall.rtjmanagement.types.explosivvara.explosivgoods.service.ExplosivGoodsService;

import static org.springframework.boot.test.context.SpringBootTest.WebEnvironment.RANDOM_PORT;

/**
 * Bas för API-tester. Startar alla REST-resurser över riktig HTTP, med validering och felhantering,
 * men utan databas: alla tjänster är mockar. Mockarna ligger här så att alla API-tester delar samma
 * Spring-kontext, vilket gör dem snabba.
 */
@SpringBootTest(webEnvironment = RANDOM_PORT, classes = AbstractResourceTest.TestApplication.class)
@AutoConfigureWebTestClient
@ActiveProfiles("junit")
public abstract class AbstractResourceTest {

	@Autowired
	protected WebTestClient webTestClient;

	@MockitoBean
	protected AttachmentService attachmentService;

	@MockitoBean
	protected MessageService messageService;

	@MockitoBean
	protected DocumentService documentService;

	@MockitoBean
	protected ErrandService errandService;

	@MockitoBean
	protected DecisionService decisionService;

	@MockitoBean
	protected MeddelandeService meddelandeService;

	@MockitoBean
	protected MetadataService metadataService;

	@MockitoBean
	protected NamespaceConfigService namespaceConfigService;

	@MockitoBean
	protected NoteService noteService;

	@MockitoBean
	protected NotificationService notificationService;

	@MockitoBean
	protected ProcessService processService;

	@MockitoBean
	protected PermitService permitService;

	@MockitoBean
	protected RemissService remissService;

	@MockitoBean
	protected StakeholderService stakeholderService;

	@MockitoBean
	protected StatisticsService statisticsService;

	@MockitoBean
	protected StatusHistoryService statusHistoryService;

	@MockitoBean
	protected BrandfarligVaraApplicationService brandfarligVaraApplicationService;

	@MockitoBean
	protected BrandfarligVaraDetailsService brandfarligVaraDetailsService;

	@MockitoBean
	protected BrandfarligVaraVerificationService brandfarligVaraVerificationService;

	@MockitoBean
	protected HazardousGoodsService hazardousGoodsService;

	@MockitoBean
	protected EgensotningApplicationService egensotningApplicationService;

	@MockitoBean
	protected EgensotningDetailsService egensotningDetailsService;

	@MockitoBean
	protected EgensotningDocumentValidationService egensotningDocumentValidationService;

	@MockitoBean
	protected EgensotningRevocationService egensotningRevocationService;

	@MockitoBean
	protected EgensotningVerificationService egensotningVerificationService;

	@MockitoBean
	protected SotningsobjektService sotningsobjektService;

	@MockitoBean
	protected ExplosivVaraApplicationService explosivVaraApplicationService;

	@MockitoBean
	protected ExplosivVaraDetailsService explosivVaraDetailsService;

	@MockitoBean
	protected ExplosivVaraVerificationService explosivVaraVerificationService;

	@MockitoBean
	protected ExplosivGoodsService explosivGoodsService;

	// Schemaläggningens lås (dept44) kräver en datakälla.
	@MockitoBean
	private DataSource dataSource;

	// Filterstödet i ärendelistan (spring-filter) kräver att JPA finns.
	@MockitoBean
	private EntityManagerFactory entityManagerFactory;

	@Configuration
	@EnableAutoConfiguration(excludeName = {
		"org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration",
		"org.springframework.boot.hibernate.autoconfigure.HibernateJpaAutoConfiguration",
		"org.springframework.boot.flyway.autoconfigure.FlywayAutoConfiguration",
		"org.springframework.boot.data.jpa.autoconfigure.DataJpaRepositoriesAutoConfiguration",
		"org.springframework.modulith.events.jpa.JpaEventPublicationAutoConfiguration",
		"org.springframework.modulith.events.config.EventPublicationAutoConfiguration"
	})
	@ComponentScan(
		basePackages = "se.sundsvall.rtjmanagement",
		useDefaultFilters = false,
		includeFilters = {
			@ComponentScan.Filter(RestController.class),
			// Nyckelkravet gäller även i API-testerna.
			@ComponentScan.Filter(type = FilterType.REGEX, pattern = ".*\\.anropare\\.AnroparConfiguration")
		})
	static class TestApplication {

		/** Testerna anropar som webben. */
		@Bean
		WebTestClientBuilderCustomizer webbensNyckel(@Value("${anropare.webb}") final String key) {
			return builder -> builder.defaultHeader(HttpHeaders.AUTHORIZATION, "Bearer " + key);
		}
	}
}
