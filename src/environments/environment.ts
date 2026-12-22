export const environment = {
  production: false,
  authUrl: 'http://localhost:8000/dev-auth-server',
  formUrl: 'http://localhost:8004/dev-form-registry',
  recordsUrl: 'http://localhost:8005/dev-record-server',  // record-server
  emailUrl: 'http://localhost:8003/dev-email-server',
  aiUrl: 'http://localhost:8006/dev-ai-server',   // AI microservice URL
  linksUrl: 'http://localhost:8007/dev-url-shortner',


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
//   production:   false,
//   authUrl:      '/dev-auth-server',
//   apiUrl:       '/dev-form-registry',
//   recordsUrl:   '/dev-record-server',  // record-server
//   linksUrl:     '/dev-url-shortener',
//   emailUrl:     '/dev-email-server',
// };

// export const environment = {
//   authUrl: `${window.location.origin}/dev-auth-server`
// };