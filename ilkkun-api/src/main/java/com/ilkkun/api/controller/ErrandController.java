package com.ilkkun.api.controller;

import com.ilkkun.api.service.ErrandService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * 심부름 REST API (Node {@code server/lib/fiveMenuApiAliases.mjs} 호환 스켈레톤).
 * <p>
 * {@code server.servlet.context-path=/api} 이므로 외부 URL은 {@code GET /api/errand} 입니다.
 * 클래스 매핑은 {@code /errand} 만 사용합니다 ({@code /api/errand} 를 넣으면 {@code /api/api/errand} 가 됨).
 */
@RestController
@RequestMapping("/errand")
public class ErrandController {

    private final ErrandService errandService;

    public ErrandController(ErrandService errandService) {
        this.errandService = errandService;
    }

    /** GET /api/errand */
    @GetMapping
    public List<Map<String, Object>> listErrands(
            @RequestParam(required = false) String status) {
        return errandService.listErrands(status);
    }

    /** GET /api/errand/{id} */
    @GetMapping("/{id}")
    public ResponseEntity<Map<String, Object>> getErrandDetail(@PathVariable String id) {
        return errandService.getErrand(id)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.status(HttpStatus.NOT_FOUND)
                        .body(Map.of("message", "Not found")));
    }

    /** POST /api/errand */
    @PostMapping
    public ResponseEntity<Map<String, Object>> createErrand(@RequestBody Map<String, Object> errandDto) {
        Map<String, Object> created = errandService.createErrand(errandDto);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    /** PATCH /api/errand/{id} */
    @PatchMapping("/{id}")
    public ResponseEntity<Map<String, Object>> updateErrand(
            @PathVariable String id,
            @RequestBody Map<String, Object> patchBody) {
        return errandService.updateErrand(id, patchBody)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.status(HttpStatus.NOT_FOUND)
                        .body(Map.of("message", "Not found")));
    }

    /** DELETE /api/errand/{id} */
    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Object>> deleteErrand(@PathVariable String id) {
        if (errandService.deleteErrand(id)) {
            return ResponseEntity.ok(Map.of("ok", true));
        }
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(Map.of("message", "Not found"));
    }
}
