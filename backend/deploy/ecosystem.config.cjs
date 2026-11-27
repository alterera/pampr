// PM2 process for the Pampr API (NestJS) on the VPS.
// Started/reloaded by deploy/remote-deploy.sh; secrets live in /var/www/pampr/api/shared/.env
// (linked into each release as .env, which ConfigModule loads).
module.exports = {
  apps: [
    {
      name: 'pampr-api',
      cwd: '/var/www/pampr/api/current',
      script: 'dist/main.js',
      // ONE instance: without Upstash Redis the chat/unlock locks are in-process.
      // Add UPSTASH_REDIS_REST_URL/TOKEN before scaling to more instances.
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '600M',
      kill_timeout: 10000, // let in-flight chat streams finish on reload
      env: {
        NODE_ENV: 'production',
        HOST: '127.0.0.1',
        PORT: '3001',
      },
      time: true,
    },
  ],
};
