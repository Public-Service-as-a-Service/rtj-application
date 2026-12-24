package se.sundsvall.rtjmanagement.maintenance;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@SuppressWarnings("unchecked")
class DatabaseCleanupSchedulerTest {

	@Mock
	private Connection connection;

	@Mock
	private Statement statement;

	@Mock
	private ResultSet tables;

	private DatabaseCleanupScheduler scheduler;

	@BeforeEach
	void setUp() throws Exception {
		final var jdbcTemplate = mock(JdbcTemplate.class);
		when(jdbcTemplate.execute(any(ConnectionCallback.class))).thenAnswer(invocation -> invocation.<ConnectionCallback<?>>getArgument(0).doInConnection(connection));
		when(connection.createStatement()).thenReturn(statement);
		when(statement.executeQuery(anyString())).thenReturn(tables);
		scheduler = new DatabaseCleanupScheduler(jdbcTemplate);
	}

	@Test
	void wipesErrandDataButKeepsConfiguration() throws Exception {
		when(tables.next()).thenReturn(true, true, true, true, true, true, false);
		when(tables.getString(1)).thenReturn("errand", "namespace_config", "lookup", "shedlock", "flyway_schema_history", "note");

		scheduler.resetDemoData();

		final var order = inOrder(statement);
		order.verify(statement).execute("SET FOREIGN_KEY_CHECKS = 0");
		order.verify(statement).executeUpdate("DELETE FROM `errand`");
		order.verify(statement).executeUpdate("DELETE FROM `note`");
		order.verify(statement).execute("SET FOREIGN_KEY_CHECKS = 1");
		verify(statement, times(2)).executeUpdate(anyString());
	}

	@Test
	void foreignKeyChecksAreRestoredOnFailure() throws Exception {
		when(tables.next()).thenReturn(true, false);
		when(tables.getString(1)).thenReturn("errand");
		when(statement.executeUpdate(anyString())).thenThrow(new SQLException("trasig"));

		assertThatThrownBy(scheduler::resetDemoData).hasMessageContaining("trasig");

		verify(statement).execute("SET FOREIGN_KEY_CHECKS = 1");
		verify(statement).close();
	}
}
