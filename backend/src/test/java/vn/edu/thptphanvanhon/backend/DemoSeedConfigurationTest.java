package vn.edu.thptphanvanhon.backend;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import vn.edu.thptphanvanhon.backend.core.seed.DemoDataSeeder;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import static org.mockito.Mockito.mock;
import static org.assertj.core.api.Assertions.assertThat;

class DemoSeedConfigurationTest {
    @Test void normalStartupDoesNotCreateKnownPasswordAccounts() {
        new ApplicationContextRunner().withUserConfiguration(DemoDataSeeder.class)
            .run(context -> assertThat(context).doesNotHaveBean(DemoDataSeeder.class));
    }
    @Test void enabledFlagOutsideDemoProfileStillDoesNotSeed() {
        new ApplicationContextRunner().withUserConfiguration(DemoDataSeeder.class)
            .withPropertyValues("app.demo.seed-enabled=true")
            .run(context -> assertThat(context).doesNotHaveBean(DemoDataSeeder.class));
    }
    @Test void demoProfileWithoutEnabledFlagDoesNotSeed() {
        new ApplicationContextRunner().withUserConfiguration(DemoDataSeeder.class)
            .withInitializer(context -> context.getEnvironment().setActiveProfiles("demo"))
            .run(context -> assertThat(context).doesNotHaveBean(DemoDataSeeder.class));
    }
    @Test void demoProfileRequiresExplicitFlagAndRegistersSeederWhenEnabled() {
        new ApplicationContextRunner().withUserConfiguration(DemoDataSeeder.class)
            .withInitializer(context -> context.getEnvironment().setActiveProfiles("demo"))
            .withPropertyValues("app.demo.seed-enabled=true")
            .withBean(JdbcTemplate.class,() -> mock(JdbcTemplate.class))
            .withBean(PasswordEncoder.class,() -> mock(PasswordEncoder.class))
            .run(context -> assertThat(context).hasSingleBean(DemoDataSeeder.class));
    }
}
