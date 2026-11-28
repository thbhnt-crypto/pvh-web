package vn.edu.thptphanvanhon.backend;

import jakarta.servlet.http.HttpServletResponse;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.async.AsyncRequestNotUsableException;
import vn.edu.thptphanvanhon.backend.core.error.AppException;
import vn.edu.thptphanvanhon.backend.core.error.GlobalExceptionHandler;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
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
        assertEquals(MediaType.APPLICATION_PROBLEM_JSON, response.getHeaders().getContentType());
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

    @Test
    @DisplayName("Overrides preset Content-Type image/jpeg cleanly without HttpMessageNotWritableException")
    void presetImageJpegContentTypeOverridesToProblemJson() throws Exception {
        var mvc = MockMvcBuilders.standaloneSetup(new ImageFaultController())
                .setControllerAdvice(handler).build();
        mvc.perform(get("/api/v1/test-image-fault").accept(MediaType.IMAGE_JPEG))
                .andExpect(status().isInternalServerError())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.code").value("INTERNAL_SERVER_ERROR"));
    }

    @Test
    @DisplayName("Swallows client abort after preset image/jpeg without throwing in exception handler")
    void clientAbortOnImageStreamDoesNotThrowHttpMessageNotWritable() throws Exception {
        var mvc = MockMvcBuilders.standaloneSetup(new ImageFaultController())
                .setControllerAdvice(handler).build();
        mvc.perform(get("/api/v1/test-image-abort").accept(MediaType.IMAGE_JPEG))
                .andExpect(status().isOk());
    }

    @RestController
    private static class EmptyController {
    }

    @RestController
    private static class ImageFaultController {
        @GetMapping("/api/v1/test-image-fault")
        public void failAfterPresetJpeg(HttpServletResponse response) {
            response.setContentType("image/jpeg");
            throw new RuntimeException("Simulated upstream stream failure");
        }

        @GetMapping("/api/v1/test-image-abort")
        public void abortAfterPresetJpeg(HttpServletResponse response) throws Exception {
            response.setContentType("image/jpeg");
            throw new AsyncRequestNotUsableException("Simulated client disconnect");
        }
    }
}
