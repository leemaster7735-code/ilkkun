package com.ilkkun.api.service;

import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * 심부름 API — Node {@code /api/errand} 와 동일 경로·메서드 parity 목표.
 */
public interface ErrandService {

    /** GET /api/errand — 목록(JSON 배열) */
    List<Map<String, Object>> listErrands(String status);

    /** GET /api/errand/{id} */
    Optional<Map<String, Object>> getErrand(String id);

    /** POST /api/errand */
    Map<String, Object> createErrand(Map<String, Object> body);

    /** PATCH /api/errand/{id} */
    Optional<Map<String, Object>> updateErrand(String id, Map<String, Object> body);

    /** DELETE /api/errand/{id} */
    boolean deleteErrand(String id);
}
