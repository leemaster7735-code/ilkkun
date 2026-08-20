-- 로컬/스테이징용 테스트 계정 (평문 비밀번호)
-- 전제: ilkkun.auth.bcrypt=false 및 위험 인지 후에만 사용. 운영에서는 강한 비밀번호·BCrypt 권장.

INSERT INTO users (username, password, name, role)
VALUES (
    'testuser',
    'ChangeThisPassword!',
    '테스트 사용자',
    'WORKER'
)
ON CONFLICT (username) DO UPDATE SET
    password = EXCLUDED.password,
    name = EXCLUDED.name,
    role = EXCLUDED.role;
