package vn.edu.thptphanvanhon.backend.core.security;

import lombok.Builder;
import lombok.Getter;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import vn.edu.thptphanvanhon.backend.modules.auth.dto.AuthPrincipalDto;
import vn.edu.thptphanvanhon.backend.modules.user.dto.GrantDto;
import vn.edu.thptphanvanhon.backend.modules.user.entity.User;

import java.util.*;

@Getter
@Builder
public class UserPrincipal implements UserDetails {

    private static final long serialVersionUID = 1L;

    private final Long id;
    private final String username;
    private final String email;
    private final String password;
    private final String fullName;
    private final String status;
    private final boolean mustChangePassword;
    private final long securityVersion;
    private final List<GrantDto> grants;
    private final List<String> permissions;
    private final Collection<? extends GrantedAuthority> authorities;

    public static UserPrincipal create(User user) {
        Set<GrantedAuthority> authorities = new HashSet<>();
        List<GrantDto> grantDtos = new ArrayList<>();
        Set<String> permissionSet = new HashSet<>();

        if (user.getGrants() != null) {
            for (var userRoleScope : user.getGrants()) {
                var role = userRoleScope.getRole();
                if (role != null) {
                    authorities.add(new SimpleGrantedAuthority("ROLE_" + role.getId().toUpperCase()));
                    grantDtos.add(GrantDto.builder()
                            .roleId(role.getId())
                            .scopeType(userRoleScope.getScopeType())
                            .scopeId(userRoleScope.getScopeId())
                            .build());

                    if (role.getPermissions() != null) {
                        for (var perm : role.getPermissions()) {
                            permissionSet.add(perm.getId());
                            authorities.add(new SimpleGrantedAuthority(perm.getId()));
                        }
                    }
                }
            }
        }

        return UserPrincipal.builder()
                .id(user.getId())
                .username(user.getUsername())
                .email(user.getEmail())
                // Session principals do not need the password hash after authentication.
                .password(null)
                .fullName(user.getFullName())
                .status(user.getStatus())
                .mustChangePassword(user.isMustChangePassword())
                .securityVersion(user.getSecurityVersion())
                .grants(grantDtos)
                .permissions(new ArrayList<>(permissionSet))
                .authorities(authorities)
                .build();
    }

    public AuthPrincipalDto toAuthPrincipalDto() {
        return AuthPrincipalDto.builder()
                .id(id)
                .username(username)
                .email(email)
                .fullName(fullName)
                .status(status)
                .mustChangePassword(mustChangePassword)
                .grants(grants)
                .permissions(permissions)
                .build();
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return authorities;
    }

    @Override
    public String getPassword() {
        return password;
    }

    @Override
    public String getUsername() {
        return username;
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return !"LOCKED".equalsIgnoreCase(status);
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return "ACTIVE".equalsIgnoreCase(status);
    }
}
