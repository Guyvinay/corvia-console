import { Injectable } from '@angular/core';

import { initializeApp } from 'firebase/app';

import {
    getMessaging,
    getToken,
    onMessage
} from 'firebase/messaging';

import { environment } from '../../../environments/environment';

@Injectable({
    providedIn: 'root'
})
export class FirebaseMessagingService {

    private app = initializeApp(environment.firebase);

    private messaging = getMessaging(this.app);

    async requestPermission(): Promise<string | null> {

        const permission = await Notification.requestPermission();

        if (permission !== 'granted') {
            return null;
        }

        const registration = await navigator.serviceWorker.register(
            '/firebase-messaging-sw.js'
        );

        const token = await getToken(this.messaging, {
            vapidKey: environment.vapidKey,
            serviceWorkerRegistration: registration
        });

        return token;

    }

    listen() {
        onMessage(this.messaging, payload => {

            console.log(payload);

            if (Notification.permission === 'granted') {
                new Notification(
                    payload.notification?.title ?? 'Notification',
                    {
                        body: payload.notification?.body ?? '',
                        icon: payload.notification?.image ?? '/favicon.ico'
                    }
                );
            }
        });
    }

}