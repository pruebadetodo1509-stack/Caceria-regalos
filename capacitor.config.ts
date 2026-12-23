const config = {
  appId: 'com.nochebuena.caceriaderegalos',
  appName: 'Cacería de Regalos',
  webDir: 'dist',
  bundledWebRuntime: false,
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: '#163b2e',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0e1d17',
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_gift',
      iconColor: '#e5a826',
      sound: 'victory_alarm.wav',
    },
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    backgroundColor: '#0e1d17',
  },
};

export default config;
