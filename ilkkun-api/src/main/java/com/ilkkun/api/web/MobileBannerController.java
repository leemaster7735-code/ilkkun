package com.ilkkun.api.web;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/**
 * 모바일 광고 배너. 최소 구현: 빈 배열 (프론트는 로컬 시드 사용).
 * 나중에 DB/JSON 파일과 연동 가능.
 */
@RestController
public class MobileBannerController {

    @GetMapping("/mobile-banners")
    public Map<String, List<Object>> list() {
        return Map.of("banners", List.of());
    }
}
