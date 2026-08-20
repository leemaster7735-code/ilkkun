package com.ilkkun.api.web;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Collections;
import java.util.List;
import java.util.Map;

/**
 * 구인/구직 공고. DB에 jobs 테이블이 있으면 조회하고, 없으면 빈 배열.
 * 테이블/컬럼은 추후 맞춰 확장하세요.
 */
@RestController
public class JobsController {

    private final JdbcTemplate jdbc;

    public JobsController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/jobs")
    public List<Map<String, Object>> list(@RequestParam(required = false) String type) {
        if (!tableExists("jobs")) {
            return Collections.emptyList();
        }
        try {
            String sql = "SELECT * FROM jobs ORDER BY id DESC";
            return jdbc.queryForList(sql);
        } catch (Exception e) {
            return Collections.emptyList();
        }
    }

    private boolean tableExists(String table) {
        try {
            Integer n = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ?",
                    Integer.class,
                    table
            );
            return n != null && n > 0;
        } catch (Exception e) {
            return false;
        }
    }
}
