package vn.edu.thptphanvanhon.backend;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.error.GlobalExceptionHandler;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class GlobalExceptionHandlerTest {

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    @Test
    @DisplayName("Maps AppException to RFC 7807 ProblemDetail response")
    void testHandleAppException() {
        AppException ex = new AppException(HttpStatus.NOT_FOUND, "RESOURCE_NOT_FOUND", "The requested entity was not found");
        ResponseEntity<ProblemDetail> response = handler.handleAppException(ex);

        assertEquals(HttpStatus.NOT_FOUND, response.getStatusCode());
        ProblemDetail problem = response.getBody();
        assertNotNull(problem);
        assertEquals("The requested entity was not found", problem.getDetail());
        assertEquals("RESOURCE_NOT_FOUND", problem.getTitle());
        assertEquals("RESOURCE_NOT_FOUND", problem.getProperties().get("code"));
        assertNotNull(problem.getProperties().get("timestamp"));
    }

    @Test
    @DisplayName("Maps IllegalArgumentException to 400 Bad Request ProblemDetail")
    void testHandleIllegalArgument() {
        IllegalArgumentException ex = new IllegalArgumentException("Invalid ID parameter");
        ResponseEntity<ProblemDetail> response = handler.handleIllegalArgument(ex);

        assertEquals(HttpStatus.BAD_REQUEST, response.getStatusCode());
        ProblemDetail problem = response.getBody();
        assertNotNull(problem);
        assertEquals("Invalid ID parameter", problem.getDetail());
        assertEquals("BAD_REQUEST", problem.getTitle());
    }

    @Test
    @DisplayName("Maps unexpected exception to 500 Internal Server Error ProblemDetail")
    void testHandleGenericException() {
        RuntimeException ex = new RuntimeException("Unexpected null pointer");
        ResponseEntity<ProblemDetail> response = handler.handleGenericException(ex);

        assertEquals(HttpStatus.INTERNAL_SERVER_ERROR, response.getStatusCode());
        ProblemDetail problem = response.getBody();
        assertNotNull(problem);
        assertEquals("An unexpected server error occurred", problem.getDetail());
        assertEquals("INTERNAL_SERVER_ERROR", problem.getTitle());
    }
    @Test
    void unknownApiPathReturnsProblemDetail404() throws Exception {
        var mvc = MockMvcBuilders.standaloneSetup(new EmptyController())
                .setControllerAdvice(handler).build();
        mvc.perform(get("/api/v1/unknown-profile-path"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @RestController
    private static class EmptyController {
    }
}
