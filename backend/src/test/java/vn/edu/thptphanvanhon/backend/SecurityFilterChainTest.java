package vn.edu.thptphanvanhon.backend;

import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.session.MapSessionRepository;
import org.springframework.session.SessionRepository;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import vn.edu.thptphanvanhon.backend.core.security.SecurityConfig;
import vn.edu.thptphanvanhon.backend.modules.auth.controller.AuthController;
import vn.edu.thptphanvanhon.backend.modules.auth.service.AuthService;
import vn.edu.thptphanvanhon.backend.modules.user.repository.UserRepository;

import javax.sql.DataSource;
import java.util.concurrent.ConcurrentHashMap;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(AuthController.class)
@Import({SecurityConfig.class, SecurityFilterChainTest.TestSessionSliceConfig.class})
@TestPropertySource(properties = "spring.main.allow-bean-definition-overriding=true")
class SecurityFilterChainTest {

    @TestConfiguration
    static class TestSessionSliceConfig {
        @Bean(name = "sessionRepository")
        public SessionRepository<?> sessionRepository() {
            return new MapSessionRepository(new ConcurrentHashMap<>());
        }

        @Bean
        public DataSource dataSource() {
            return Mockito.mock(DataSource.class);
        }

        @Bean
        public PlatformTransactionManager transactionManager() {
            return Mockito.mock(PlatformTransactionManager.class);
        }
    }

    @Autowired MockMvc mvc;
    @MockitoBean AuthService auth;
    @MockitoBean UserRepository users;
    @Test void anonymousMeIs401ProblemJsonAndMutationWithoutCsrfIs403() throws Exception {
        mvc.perform(get("/api/v1/auth/me")).andExpect(status().isUnauthorized()).andExpect(content().contentTypeCompatibleWith("application/problem+json")).andExpect(jsonPath("$.title").value("UNAUTHORIZED"));
        mvc.perform(post("/api/v1/auth/login").contentType("application/json").content("{\"username\":\"a\",\"password\":\"b\"}"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.title").value("FORBIDDEN"));
    }
    @Test void csrfEndpointIssuesReadableCookieAndHeaderContract() throws Exception {
        mvc.perform(get("/api/v1/auth/csrf")).andExpect(status().isOk()).andExpect(cookie().exists("XSRF-TOKEN"))
                .andExpect(jsonPath("$.data.headerName").value("X-XSRF-TOKEN"));
    }
}
