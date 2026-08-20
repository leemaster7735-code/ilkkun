package com.ilkkun.api.auth;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class AuthService {

    public sealed interface LoginAttempt permits LoginAttempt.Success, LoginAttempt.Invalid,
            LoginAttempt.PendingApproval, LoginAttempt.Rejected {
        record Success(LoginResult result) implements LoginAttempt {}

        record Invalid() implements LoginAttempt {}

        record PendingApproval() implements LoginAttempt {}

        record Rejected(String reason) implements LoginAttempt {}
    }

    private final JdbcTemplate jdbc;
    private final RegistrationFileAuthService registrationFileAuth;
    private final BCryptPasswordEncoder bcryptEncoder = new BCryptPasswordEncoder();

    @Value("${ilkkun.sql.users-login}")
    private String usersLoginSql;

    @Value("${ilkkun.auth.bcrypt:false}")
    private boolean bcrypt;

    public AuthService(JdbcTemplate jdbc, RegistrationFileAuthService registrationFileAuth) {
        this.jdbc = jdbc;
        this.registrationFileAuth = registrationFileAuth;
    }

    public LoginAttempt login(String username, String rawPassword) {
        if (username == null || username.isBlank()) {
            return new LoginAttempt.Invalid();
        }
        String trimmed = username.trim();
        List<UserRow> rows = jdbc.query(
                usersLoginSql,
                (rs, rowNum) -> mapUser(rs),
                trimmed
        );
        if (!rows.isEmpty()) {
            UserRow u = rows.get(0);
            boolean ok = bcrypt
                    ? bcryptEncoder.matches(rawPassword, nullToEmpty(u.password()))
                    : nullToEmpty(u.password()).equals(rawPassword);
            if (!ok) {
                return new LoginAttempt.Invalid();
            }
            String token = "ilkkun_" + UUID.randomUUID();
            return new LoginAttempt.Success(new LoginResult(
                    token,
                    new UserDto(stringId(u.id()), nullToEmpty(u.name()), normalizeRole(u.role()))
            ));
        }

        Optional<LoginResult> fileLogin = registrationFileAuth.tryFileAccountLogin(trimmed, rawPassword);
        if (fileLogin.isPresent()) {
            return new LoginAttempt.Success(fileLogin.get());
        }

        RegistrationFileAuthService.PendingCheck hold = registrationFileAuth.checkPendingGate(trimmed);
        RegistrationFileAuthService.PendingGate gate = hold.gate();
        if (gate == RegistrationFileAuthService.PendingGate.PENDING_APPROVAL) {
            return new LoginAttempt.PendingApproval();
        }
        if (gate == RegistrationFileAuthService.PendingGate.REJECTED) {
            return new LoginAttempt.Rejected(
                    hold.rejectReason() == null ? "" : hold.rejectReason());
        }
        return new LoginAttempt.Invalid();
    }

    private static String nullToEmpty(String s) {
        return s == null ? "" : s;
    }

    private static String stringId(Object id) {
        if (id == null) {
            return "";
        }
        return id.toString();
    }

    private static String normalizeRole(String role) {
        if (role == null || role.isBlank()) {
            return "WORKER";
        }
        String r = role.trim().toUpperCase();
        if (r.startsWith("ROLE_")) {
            r = r.substring(5);
        }
        if (r.contains("EMPLOYER")) {
            return "EMPLOYER";
        }
        if (r.contains("ADMIN")) {
            return "ADMIN";
        }
        return "WORKER";
    }

    private static UserRow mapUser(ResultSet rs) throws SQLException {
        Object id = rs.getObject("id");
        return new UserRow(
                id,
                rs.getString("username"),
                rs.getString("password"),
                rs.getString("name"),
                rs.getString("role")
        );
    }

    private record UserRow(Object id, String username, String password, String name, String role) {}
}
