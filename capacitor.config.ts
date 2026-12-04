import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'org.livingworld.app',
  appName: 'Living World',
  webDir: 'dist',
  plugins: { SystemBars: { initialViewportFitValueHint: 'cover' } },
};

export default config;
