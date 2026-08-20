package com.ilkkun.api.service;

import org.springframework.stereotype.Service;

import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * 심부름 비즈니스 로직 스텁 — PG·jobs 테이블 연동은 추후 구현.
 */
@Service
public class ErrandServiceImpl implements ErrandService {

    @Override
    public List<Map<String, Object>> listErrands(String status) {
        // TODO: menuSegment=errand 필터·Node handlePublicJobsListRoute parity
        return Collections.emptyList();
    }

    @Override
    public Optional<Map<String, Object>> getErrand(String id) {
        // TODO: jobs / mobile_jobs_errand 조회
        return Optional.empty();
    }

    @Override
    public Map<String, Object> createErrand(Map<String, Object> body) {
        // TODO: POST /api/errand → handlePostJobsCreate parity
        return body != null ? body : Collections.emptyMap();
    }

    @Override
    public Optional<Map<String, Object>> updateErrand(String id, Map<String, Object> body) {
        // TODO: PATCH /api/errand/{id} → patchJobHandler parity
        return Optional.empty();
    }

    @Override
    public boolean deleteErrand(String id) {
        // TODO: DELETE /api/errand/{id}
        return false;
    }
}
