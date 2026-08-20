import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ilkkun.urban.connection',
  appName: '일꾼',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  }
};

export default config;