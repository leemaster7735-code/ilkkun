# ilkkun-api

일꾼 모바일용 **Spring Boot 3** 최소 API 뼈대입니다.

## 준비

- JDK 17+
- Maven 3.9+ (`mvn -v`)
- PostgreSQL (`ilkkun_db`, 사용자 `ilkkun`)

## 설정

`src/main/resources/application.properties` 에서 **`spring.datasource.password`** 와 필요 시 **`ilkkun.sql.users-login`** 을 수정하세요.

기본 로그인 SQL은 `users` 테이블에 **`username`, `password`, `name`, `role`, `id`** 컬럼이 있다고 가정합니다. 실제 스키마가 다르면 서버에서:

```bash
sudo -u postgres psql -d ilkkun_db -c "\d users"
```

결과에 맞춰 `ilkkun.sql.users-login` 한 줄을 고치면 됩니다.

## 빌드

```bash
cd ilkkun-api
mvn -DskipTests package
```

실행 JAR: `target/ilkkun-api-0.0.1-SNAPSHOT.jar`

## 로컬 실행

```bash
java -jar target/ilkkun-api-0.0.1-SNAPSHOT.jar
```

- 헬스: `http://127.0.0.1:9090/api/health`
- 로그인: `POST http://127.0.0.1:9090/api/auth/login`  
  Body: `{"username":"...","password":"..."}`

## 서버 배포

JAR를 `/root/ilkkun-api/` 로 올린 뒤:

```bash
java -jar /root/ilkkun-api/ilkkun-api-0.0.1-SNAPSHOT.jar
```

Nginx에서 `api.ilkkun.store` → `127.0.0.1:9090` 프록시.

## 아직 없는 기능

`/jobs` POST, 매칭, 채팅 등은 **엔드포인트만** 모바일에 정의되어 있고, 이 JAR에는 **최소 구현**만 있습니다. 필요 시 컨트롤러·테이블을 단계적으로 추가하세요.
