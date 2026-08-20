package com.ilkkun.api;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.ComponentScan;

/**
 * Spring Boot entry for the {@code ilkkun-api} Maven module (Java).
 * <p>
 * TypeScript 공용 REST·계약 패키지는 모노레포 {@code packages/ilkkun-api} ({@literal @ilkkun/api}) 이며, 본 Java 애플리케이션과는 별도입니다.
 * Job·공지 등 한글 카테고리 표준 문자열을 Java 쪽에서도 쓰게 되면 {@code packages/ilkkun-api/src/contract/errandCanonical.ts} 및
 * {@code mobile/services/errand/errandMatchHistoryRules.mjs} 의 {@code ERRAND_CATEGORY_CANONICAL} 과 동일하게 유지하고,
 * 모노레포 루트에서 {@code npm run verify:contracts} 또는 {@code npm run verify:all} 로 정렬을 검증합니다({@code verify:contracts} 는 {@code verify:nvmrc} 로 루트·{@code admin/.nvmrc} 버전 일치를 선행 검사).
 * 모노레포를 GitHub 루트로 둘 때는 Actions {@code verify-all (dispatch)}({@code .github/workflows/verify-all-dispatch.yml}) 로 {@code verify:all} 과 동일 검증을 수동 실행할 수 있습니다.
 * <p>
 * {@code @ComponentScan(basePackages = "com.ilkkun.api")} 로 {@code controller}, {@code service}, {@code web}, {@code auth} 하위 패키지를 스캔합니다.
 */
@SpringBootApplication
@ComponentScan(basePackages = "com.ilkkun.api")
public class IlkkunApiApplication {

    public static void main(String[] args) {
        SpringApplication.run(IlkkunApiApplication.class, args);
    }
}
