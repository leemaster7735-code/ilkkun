package com.ilkkun.api.auth;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.Optional;
import java.util.UUID;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

/**
 * Node {@code registrationApi.mjs}와 동일한 JSON 파일을 읽어 승인 계정 로그인 및
 * 검수 대기/반려 상태를 판별합니다. salt는 UTF-8 바이트, PBKDF2-HMAC-SHA512 120000회, 64바이트 키.
 */
@Service
public class RegistrationFileAuthService {

    private final ObjectMapper objectMapper;

    @Value("${ilkkun.registration.data-dir:}")
    private String dataDir;

    public RegistrationFileAuthService(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    private boolean enabled() {
        return dataDir != null && !dataDir.isBlank();
    }

    private static String normalizeLoginId(String id) {
        if (id == null) {
            return "";
        }
        return id.trim().toLowerCase();
    }

    public Optional<LoginResult> tryFileAccountLogin(String username, String rawPassword) {
        if (!enabled()) {
            return Optional.empty();
        }
        String u = normalizeLoginId(username);
        if (u.isEmpty()) {
            return Optional.empty();
        }
        Path path = Path.of(dataDir.trim(), "registration-accounts.json");
        if (!Files.isRegularFile(path)) {
            return Optional.empty();
        }
        try {
            JsonNode root = objectMapper.readTree(Files.readString(path, StandardCharsets.UTF_8));
            JsonNode users = root.path("users");
            if (!users.isObject()) {
                return Optional.empty();
            }
            JsonNode acc = users.get(u);
            if (acc == null || !acc.isObject()) {
                return Optional.empty();
            }
            String salt = text(acc, "salt");
            String hash = text(acc, "passwordHash");
            if (salt.isEmpty() || hash.isEmpty()) {
                return Optional.empty();
            }
            if (!verifyPbkdf2Sha512(rawPassword, salt, hash)) {
                return Optional.empty();
            }
            String name = text(acc, "name");
            if (name.isEmpty()) {
                name = u;
            }
            String role = normalizeRole(text(acc, "role"));
            String token = "ilkkun_" + UUID.randomUUID();
            return Optional.of(new LoginResult(token, new UserDto(u, name, role)));
        } catch (Exception e) {
            return Optional.empty();
        }
    }

    public enum PendingGate {
        NONE,
        PENDING_APPROVAL,
        REJECTED
    }

    public record PendingCheck(PendingGate gate, String rejectReason) {}

    public PendingCheck checkPendingGate(String username) {
        if (!enabled()) {
            return new PendingCheck(PendingGate.NONE, "");
        }
        String u = normalizeLoginId(username);
        if (u.isEmpty()) {
            return new PendingCheck(PendingGate.NONE, "");
        }
        Path path = Path.of(dataDir.trim(), "registration-pending.json");
        if (!Files.isRegularFile(path)) {
            return new PendingCheck(PendingGate.NONE, "");
        }
        try {
            JsonNode arr = objectMapper.readTree(Files.readString(path, StandardCharsets.UTF_8));
            if (!arr.isArray()) {
                return new PendingCheck(PendingGate.NONE, "");
            }
            for (JsonNode p : arr) {
                String loginId = normalizeLoginId(text(p, "loginId"));
                if (!u.equals(loginId)) {
                    continue;
                }
                String status = text(p, "status").toLowerCase();
                if ("pending_review".equals(status)) {
                    return new PendingCheck(PendingGate.PENDING_APPROVAL, "");
                }
                if ("rejected".equals(status)) {
                    return new PendingCheck(PendingGate.REJECTED, text(p, "rejectReason"));
                }
            }
        } catch (Exception ignored) {
            // treat as no gate
        }
        return new PendingCheck(PendingGate.NONE, "");
    }

    private static String text(JsonNode node, String field) {
        JsonNode v = node.path(field);
        if (v.isMissingNode() || v.isNull()) {
            return "";
        }
        return v.asText("");
    }

    private static String normalizeRole(String roleStr) {
        if (roleStr == null || roleStr.isBlank()) {
            return "WORKER";
        }
        String r = roleStr.trim().toUpperCase();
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

    private static boolean verifyPbkdf2Sha512(String password, String saltString, String expectedHex) {
        try {
            byte[] saltBytes = saltString.getBytes(StandardCharsets.UTF_8);
            SecretKeyFactory skf = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA512");
            PBEKeySpec spec = new PBEKeySpec(password.toCharArray(), saltBytes, 120000, 64 * 8);
            byte[] derived = skf.generateSecret(spec).getEncoded();
            spec.clearPassword();
            byte[] expected = parseHex(expectedHex);
            return expected != null && MessageDigest.isEqual(derived, expected);
        } catch (Exception e) {
            return false;
        }
    }

    private static byte[] parseHex(String hex) {
        if (hex == null) {
            return null;
        }
        String s = hex.trim();
        if ((s.length() & 1) != 0) {
            return null;
        }
        int n = s.length() / 2;
        byte[] out = new byte[n];
        for (int i = 0; i < n; i++) {
            int hi = Character.digit(s.charAt(i * 2), 16);
            int lo = Character.digit(s.charAt(i * 2 + 1), 16);
            if (hi < 0 || lo < 0) {
                return null;
            }
            out[i] = (byte) ((hi << 4) | lo);
        }
        return out;
    }
}
