/**
 * 사용: pm2 start deploy/pm2.ecosystem.example.cjs
 * 배포 전 cwd, script 경로를 서버 실제 경로로 수정하세요.
 */
module.exports = {
  apps: [
    {
      name: 'ilkkun-node',
      cwd: '/var/www/ilkkun-mobile',
      script: 'server/index.mjs',
      interpreter: 'node',
      env: {
        NODE_ENV: 'production',
        PORT: 8888,
        HOST: '127.0.0.1',
        // ILKKUN_ADMIN_TOKEN: '...',
      },
    },
  ],
};
