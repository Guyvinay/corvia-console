import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormControl } from '@angular/forms';
import { MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';

import { SettingsService } from '../../settings/services/settings.service';
import { TenantMember } from '../../settings/settings.models';
import { initials } from '../../../core/services/chat.service';

@Component({
  selector: 'app-new-conversation-dialog',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule,
    MatDialogModule, MatIconModule,
    MatButtonModule, MatProgressSpinnerModule,
  ],
  templateUrl: './new-conversation-dialog.component.html',
  styleUrls: ['./new-conversation-dialog.component.scss'],
})
export class NewConversationDialogComponent implements OnInit {
  allMembers: TenantMember[] = [];
  filteredMembers: TenantMember[] = [];
  loading = true;
  searchControl = new FormControl('');

  constructor(
    private dialogRef: MatDialogRef<NewConversationDialogComponent>,
    private settingsService: SettingsService,
  ) { }

  ngOnInit(): void {
    this.settingsService.getMembers().subscribe({
      next: (members) => {
        this.allMembers = members;
        this.filteredMembers = members;
        this.loading = false;
      },
      error: () => { this.loading = false; },
    });

    this.searchControl.valueChanges
      .pipe(debounceTime(200), distinctUntilChanged())
      .subscribe(q => {
        const query = (q ?? '').toLowerCase().trim();
        this.filteredMembers = query
          ? this.allMembers.filter(m =>
            (m.name || '').toLowerCase().includes(query) ||
            (m.email || '').toLowerCase().includes(query))
          : this.allMembers;
      });
  }

  select(member: TenantMember): void {
    this.dialogRef.close({ email: member.email, name: member.name || member.email });
  }

  close(): void { this.dialogRef.close(); }

  initials(member: TenantMember): string {
    return initials(member.name || member.email);
  }
}

