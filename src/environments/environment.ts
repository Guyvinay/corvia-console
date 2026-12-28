export const environment = {
  production: false,
  authUrl: 'http://localhost:8080/dev-auth-server',
  emailUrl: 'http://localhost:8082/dev-email-server',
  aiUrl: 'http://localhost:8081/dev-ai-server',   // AI microservice URL
  linksUrl: 'http://localhost:8083/dev-url-shortner',


  firebase:
  {
    apiKey: "xxxxxxxx",
    authDomain: "xxxxxxxx.firebaseapp.com",
    projectId: "xxxxxxxx",
    storageBucket: "xxxxxxxx.appspot.com",
    messagingSenderId: "123456789",
    appId: "xxxxxxxx",
    vapidKey: "xxxxxxxx-xxxxxxxx-xxxxxxxx"

  },
  vapidKey:
    'xxxxxxxx-xxxxxxxx-xxxxxxxx'

};

// export const environment = {
//   production: true,
//   authUrl: 'https://corvia-ai-dev.duckdns.org/dev-auth-server',
//   emailUrl: 'https://corvia-ai-dev.duckdns.org/dev-email-server',
//   aiUrl: 'https://corvia-ai-dev.duckdns.org/dev-ai-server',
//   linksUrl: 'https://corvia-ai-dev.duckdns.org/dev-url-shortner',

//   firebase:
//   {
//     apiKey: "xxxxxxxx",
//     authDomain: "xxxxxxxx.firebaseapp.com",
//     projectId: "xxxxxxxx",
//     storageBucket: "xxxxxxxx.appspot.com",
//     messagingSenderId: "123456789",
//     appId: "xxxxxxxx",
//     vapidKey: "xxxxxxxx-xxxxxxxx-xxxxxxxx"

//   },
//   vapidKey:
//     'xxxxxxxx-xxxxxxxx-xxxxxxxx'
// };

// export const environment = {
//   production:   false,
//   authUrl:      '/dev-auth-server',
//   linksUrl:     '/dev-url-shortener',
//   emailUrl:     '/dev-email-server',
// };

// export const environment = {
//   authUrl: `${window.location.origin}/dev-auth-server`
// };