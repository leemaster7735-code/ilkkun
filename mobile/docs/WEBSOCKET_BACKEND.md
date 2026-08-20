# ilkkun-api WebSocket 실시간 매칭 알림 설정

Spring Boot ilkkun-api 프로젝트에 WebSocket을 추가하려면 아래를 적용하세요.

## 1. pom.xml 의존성 추가

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-websocket</artifactId>
</dependency>
```

## 2. WebSocketConfig.java

`src/main/java/com/ilkkun/config/WebSocketConfig.java`:

```java
package com.ilkkun.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;
import com.ilkkun.websocket.MatchWebSocketHandler;

@Configuration
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {

    private final MatchWebSocketHandler matchHandler;

    public WebSocketConfig(MatchWebSocketHandler matchHandler) {
        this.matchHandler = matchHandler;
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(matchHandler, "/ws").setAllowedOrigins("*");
    }
}
```

## 3. MatchWebSocketHandler.java

`src/main/java/com/ilkkun/websocket/MatchWebSocketHandler.java`:

```java
package com.ilkkun.websocket;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;

public class MatchWebSocketHandler extends TextWebSocketHandler {

    private static final ObjectMapper mapper = new ObjectMapper();
    private static final CopyOnWriteArrayList<WebSocketSession> sessions = new CopyOnWriteArrayList<>();

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        sessions.add(session);
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        sessions.remove(session);
    }

    public static void broadcast(String eventName, Object payload) {
        try {
            String json = mapper.writeValueAsString(Map.of("name", eventName, "payload", payload != null ? payload : Map.of()));
            TextMessage msg = new TextMessage(json);
            for (WebSocketSession s : sessions) {
                if (s.isOpen()) s.sendMessage(msg);
            }
        } catch (IOException ignored) {}
    }
}
```

## 4. MatchService 수정

MatchService에서 requestMatch와 confirm 후 broadcast 호출:

```java
// requestMatch 끝에 추가
MatchWebSocketHandler.broadcast("match_requested", Map.of(
    "matchId", mr.getId(),
    "jobId", jobId,
    "requesterId", requesterId,
    "status", "PENDING"
));

// confirm 끝에 추가
MatchWebSocketHandler.broadcast("match_confirmed", Map.of(
    "matchId", mr.getId(),
    "jobId", job.getId(),
    "status", "CONFIRMED"
));
```

MatchWebSocketHandler를 import 하고, requestMatch/confirm 메서드 끝에 위 broadcast 호출을 추가하세요.
