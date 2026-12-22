import {
  Component, OnInit, ChangeDetectionStrategy, ChangeDetectorRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import { NotificationCenterService } from '../services/notification-center.service';
import {
  NotificationPreference, NotificationEventType,
  NOTIFICATION_EVENT_META,
} from '../notification-center.models';

interface GroupedPrefs {
  group: string;
  prefs: (NotificationPreference & { meta: typeof NOTIFICATION_EVENT_META[NotificationEventType] })[];
}

@Component({
  selector: 'app-notification-preferences',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, RouterModule,
    MatIconModule, MatSlideToggleModule,
    MatProgressSpinnerModule, MatSnackBarModule,
  ],
  templateUrl: './notification-preferences.component.html',
  styleUrls: ['./notification-preferences.component.scss'],
})
export class NotificationPreferencesComponent implements OnInit {
  grouped: GroupedPrefs[] = [];
  loading = true;
  saving  = false;

  // Local working copy
  private prefs: NotificationPreference[] = [];

  constructor(
    private svc: NotificationCenterService,
    private snackBar: MatSnackBar,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    this.svc.getPreferences().subscribe({
      next: r => {
        this.prefs   = r;
        this.grouped = this.buildGroups(r);
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.loading = false; this.cdr.markForCheck(); },
    });
  }

  private buildGroups(prefs: NotificationPreference[]): GroupedPrefs[] {
    const map = new Map<string, GroupedPrefs>();
    for (const pref of prefs) {
      const meta  = NOTIFICATION_EVENT_META[pref.eventType as NotificationEventType];
      if (!meta) continue;
      const group = meta.group;
      if (!map.has(group)) map.set(group, { group, prefs: [] });
      map.get(group)!.prefs.push({ ...pref, meta });
    }
    return Array.from(map.values());
  }

  toggle(
    pref: NotificationPreference & { meta: typeof NOTIFICATION_EVENT_META[NotificationEventType] },
    channel: 'inApp' | 'email' | 'push',
    value: boolean,
  ): void {
    pref[channel] = value;

    // Optimistic update in local prefs
    this.prefs = this.prefs.map(p =>
      p.eventType === pref.eventType ? { ...p, [channel]: value } : p,
    );

    this.svc.updatePreference(pref.eventType, { [channel]: value }).subscribe({
      error: () => {
        // Rollback
        pref[channel] = !value;
        this.cdr.markForCheck();
        this.snackBar.open('Failed to update preference', 'Dismiss', { duration: 4000 });
      },
    });
  }

  saveAll(): void {
    this.saving = true;
    this.svc.updateAllPreferences(this.prefs).subscribe({
      next: () => {
        this.saving = false;
        this.snackBar.open('Preferences saved', undefined, { duration: 2500 });
        this.cdr.markForCheck();
      },
      error: () => {
        this.saving = false;
        this.snackBar.open('Failed to save', 'Dismiss', { duration: 4000 });
        this.cdr.markForCheck();
      },
    });
  }

  // Toggle all channels for a group
  toggleGroupChannel(group: GroupedPrefs, channel: 'inApp' | 'email' | 'push', value: boolean): void {
    group.prefs.forEach(p => this.toggle(p, channel, value));
  }

  isGroupAllEnabled(group: GroupedPrefs, channel: 'inApp' | 'email' | 'push'): boolean {
    return group.prefs.every(p => p[channel]);
  }
}
