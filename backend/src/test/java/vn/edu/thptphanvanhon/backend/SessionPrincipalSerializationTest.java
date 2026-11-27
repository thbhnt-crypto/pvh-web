package vn.edu.thptphanvanhon.backend;
import org.junit.jupiter.api.Test;
import vn.edu.thptphanvanhon.backend.core.security.UserPrincipal;
import vn.edu.thptphanvanhon.backend.modules.user.entity.*;
import vn.edu.thptphanvanhon.backend.modules.academic.dto.AcademicYearDtos.AcademicYearDto;
import java.io.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

class SessionPrincipalSerializationTest {
    @Test void jdbcSessionGraphSerializesWithGrantsWithoutPasswordHash() throws Exception {
        var role=Role.builder().id("teacher").build();
        var user=User.builder().id(1L).username("teacher").passwordHash("private-hash").build();
        user.setGrants(List.of(UserRoleScope.builder().role(role).scopeType("CLASS").scopeId("10").build()));
        var p=UserPrincipal.create(user); var bytes=new ByteArrayOutputStream();
        try(var out=new ObjectOutputStream(bytes)) { out.writeObject(p); }
        try(var in=new ObjectInputStream(new ByteArrayInputStream(bytes.toByteArray()))) {
            var restored=(UserPrincipal)in.readObject(); assertEquals("10",restored.getGrants().getFirst().getScopeId()); assertNull(restored.getPassword());
        }
    }
    @Test void currentYearMatchesTheFrontendContract() {
        var mapper=tools.jackson.databind.json.JsonMapper.builder().build();
        var tree=mapper.readTree(mapper.writeValueAsString(new AcademicYearDto(1L,"2026",null,null,true)));
        assertTrue(tree.get("isCurrent").asBoolean()); assertNull(tree.get("current"));
    }
}
