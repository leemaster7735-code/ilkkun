package com.ilkkun.api.auth;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    public record LoginBody(
            @NotBlank String username,
            @NotBlank String password
    ) {}

    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody LoginBody body) {
        AuthService.LoginAttempt attempt = authService.login(body.username(), body.password());
        if (attempt instanceof AuthService.LoginAttempt.Success success) {
            LoginResult result = success.result();
            return ResponseEntity.ok(Map.of(
                    "accessToken", result.accessToken(),
                    "token", result.accessToken(),
                    "user", Map.of(
                            "id", result.user().id(),
                            "name", result.user().name(),
                            "role", result.user().role()
                    )
            ));
        }
        if (attempt instanceof AuthService.LoginAttempt.Invalid) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "아이디 또는 비밀번호가 올바르지 않습니다."));
        }
        if (attempt instanceof AuthService.LoginAttempt.PendingApproval) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of(
                            "code", "PENDING_APPROVAL",
                            "message", "관리자 검수 중입니다. 승인 후 로그인할 수 있습니다."
                    ));
        }
        if (attempt instanceof AuthService.LoginAttempt.Rejected rejected) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of(
                            "code", "REJECTED",
                            "message", "서류 검수가 반려되었습니다. 안내에 따라 재제출해 주세요.",
                            "reason", rejected.reason() == null ? "" : rejected.reason()
                    ));
        }
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(Map.of("message", "아이디 또는 비밀번호가 올바르지 않습니다."));
    }
}
