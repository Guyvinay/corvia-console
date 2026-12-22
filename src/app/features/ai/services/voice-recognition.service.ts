import { Injectable, NgZone } from '@angular/core';
import { Observable, Subject, BehaviorSubject } from 'rxjs';

declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}

export interface VoiceRecognitionResult {
  transcript: string;
  isFinal: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class VoiceRecognitionService {
  private recognition: any = null;
  private isListeningSubject = new BehaviorSubject<boolean>(false);
  private textSubject = new Subject<VoiceRecognitionResult>();
  private errorSubject = new Subject<string>();

  isListening$ = this.isListeningSubject.asObservable();
  text$ = this.textSubject.asObservable();
  error$ = this.errorSubject.asObservable();

  constructor(private zone: NgZone) {
    this.initRecognition();
  }

  isSupported(): boolean {
    return typeof window !== 'undefined' &&
      !!(window.SpeechRecognition || (window as any).webkitSpeechRecognition);
  }

  private initRecognition(): void {
    if (!this.isSupported()) return;

    try {
      const SpeechRecognition = window.SpeechRecognition || (window as any).webkitSpeechRecognition;
      this.recognition = new SpeechRecognition();
      this.recognition.continuous = true;
      this.recognition.interimResults = true;
      this.recognition.lang = navigator.language || 'en-US';

      this.recognition.onstart = () => {
        this.zone.run(() => {
          this.isListeningSubject.next(true);
        });
      };

      this.recognition.onresult = (event: any) => {
        let interim = '';
        let final = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            final += event.results[i][0].transcript;
          } else {
            interim += event.results[i][0].transcript;
          }
        }

        const text = (final || interim).trim();
        if (text) {
          this.zone.run(() => {
            this.textSubject.next({
              transcript: text,
              isFinal: !!final
            });
          });
        }
      };

      this.recognition.onerror = (event: any) => {
        this.zone.run(() => {
          console.warn('[Voice Recognition] error:', event.error);
          this.errorSubject.next(event.error);
          if (event.error !== 'no-speech') {
            this.isListeningSubject.next(false);
          }
        });
      };

      this.recognition.onend = () => {
        this.zone.run(() => {
          this.isListeningSubject.next(false);
        });
      };
    } catch (err) {
      console.warn('[Voice Recognition] Failed to initialize SpeechRecognition:', err);
    }
  }

  start(): void {
    if (!this.recognition) {
      this.initRecognition();
    }
    if (this.recognition && !this.isListeningSubject.value) {
      try {
        this.recognition.start();
      } catch (e) {
        console.warn('[Voice Recognition] start error:', e);
      }
    }
  }

  stop(): void {
    if (this.recognition && this.isListeningSubject.value) {
      try {
        this.recognition.stop();
      } catch (e) {
        console.warn('[Voice Recognition] stop error:', e);
      }
    }
  }
}
