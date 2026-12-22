import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { interval, Subscription } from 'rxjs';
import { switchMap, startWith, takeWhile } from 'rxjs/operators';

import { EmailSenderService } from '../services/email-sender.service';
import {
  EmailTemplate, Campaign, EmailContact, UploadResult,
  IndividualContactInput, CampaignProgress
} from '../email-sender.models';
import { EmailRestrictionsDialogComponent } from '../settings/email-restrictions-dialog.component';

export type UploadMode = 'csv' | 'raw-csv' | 'pdf' | 'html' | 'individual';
export type WizardStep = 'setup' | 'uploading' | 'report' | 'sending' | 'done';

@Component({
  selector: 'app-new-campaign',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule, FormsModule,
    MatIconModule, MatButtonModule,
    MatProgressSpinnerModule, MatSnackBarModule, MatDialogModule,
  ],
  templateUrl: './new-campaign.component.html',
  styleUrls: ['./new-campaign.component.scss'],
})
export class NewCampaignComponent implements OnInit, OnDestroy {
  step: WizardStep = 'setup';
  uploadMode: UploadMode = 'csv';

  templates: EmailTemplate[] = [];
  existingCampaigns: Campaign[] = [];
  loadingTemplates = true;
  loadingCampaigns = true;

  setupForm!: FormGroup;
  enforceCooldown = true;

  // Individual contact input rows
  individualContacts: IndividualContactInput[] = [{ email: '', name: '', company: '' }];

  // Files selected
  selectedFiles: File[] = [];
  dragOver = false;

  // After upload / extract
  uploadResult: UploadResult | null = null;
  extractedEmails: string[] = [];

  // Sending progress
  sentCount = 0;
  failedCount = 0;
  skippedCount = 0;
  readyCount = 0;
  totalToSend = 0;

  get eligibleContactsCount(): number {
    if (!this.uploadResult?.contacts) return 0;
    return this.uploadResult.contacts.filter(c => c.status !== 'SKIPPED').length;
  }
  pollSub?: Subscription;

  constructor(
    private fb: FormBuilder,
    private svc: EmailSenderService,
    private route: ActivatedRoute,
    private router: Router,
    private snackBar: MatSnackBar,
    private dialog: MatDialog,
  ) {}

  ngOnInit(): void {
    const preselectedCampaignId = this.route.snapshot.queryParamMap.get('campaignId');

    this.setupForm = this.fb.group({
      campaignSelection: [preselectedCampaignId ? 'existing' : 'new', Validators.required],
      existingCampaignId: [preselectedCampaignId || ''],
      campaignName: ['', [Validators.maxLength(80)]],
      templateId:   [''],
    });

    this.updateValidators(this.setupForm.value.campaignSelection);

    this.setupForm.get('campaignSelection')?.valueChanges.subscribe(mode => {
      this.updateValidators(mode);
    });

    this.setupForm.get('existingCampaignId')?.valueChanges.subscribe(id => {
      if (id && this.existingCampaigns.length) {
        const found = this.existingCampaigns.find(c => c.id === id);
        if (found && found.templateId) {
          this.setupForm.patchValue({ templateId: found.templateId }, { emitEvent: false });
        }
      }
    });

    this.svc.getTemplates().subscribe({
      next: t => { this.templates = t.data.content; this.loadingTemplates = false; },
      error: () => { this.loadingTemplates = false; },
    });

    this.svc.getCampaigns().subscribe({
      next: c => {
        this.existingCampaigns = c.data.content;
        this.loadingCampaigns = false;
        if (preselectedCampaignId) {
          const found = this.existingCampaigns.find(camp => camp.id === preselectedCampaignId);
          if (found && found.templateId) {
            this.setupForm.patchValue({ templateId: found.templateId }, { emitEvent: false });
          }
        }
      },
      error: () => { this.loadingCampaigns = false; },
    });
  }

  private updateValidators(mode: 'new' | 'existing'): void {
    const nameCtrl = this.setupForm.get('campaignName');
    const templateCtrl = this.setupForm.get('templateId');
    const existingCtrl = this.setupForm.get('existingCampaignId');

    if (mode === 'new') {
      nameCtrl?.setValidators([Validators.required, Validators.maxLength(80)]);
      templateCtrl?.setValidators([Validators.required]);
      existingCtrl?.clearValidators();
    } else {
      nameCtrl?.clearValidators();
      templateCtrl?.clearValidators();
      existingCtrl?.setValidators([Validators.required]);
    }
    nameCtrl?.updateValueAndValidity();
    templateCtrl?.updateValueAndValidity();
    existingCtrl?.updateValueAndValidity();
  }

  ngOnDestroy(): void { this.pollSub?.unsubscribe(); }

  // ── Mode & file selection ─────────────────────────────────────────────────

  setMode(mode: UploadMode): void {
    this.uploadMode = mode;
    this.selectedFiles = [];
    this.extractedEmails = [];
  }

  onFileInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files) this.addFiles(Array.from(input.files));
    input.value = '';
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragOver = false;
    if (event.dataTransfer?.files) this.addFiles(Array.from(event.dataTransfer.files));
  }

  onDragOver(event: DragEvent): void { event.preventDefault(); this.dragOver = true; }
  onDragLeave(): void { this.dragOver = false; }

  private addFiles(files: File[]): void {
    if (this.uploadMode === 'csv' || this.uploadMode === 'raw-csv') {
      const csvFiles = files.filter(f => f.name.toLowerCase().endsWith('.csv') || f.name.toLowerCase().endsWith('.txt'));
      if (this.uploadMode === 'csv') {
        this.selectedFiles = csvFiles.slice(0, 1);
      } else {
        this.selectedFiles = [...this.selectedFiles, ...csvFiles];
      }
    } else if (this.uploadMode === 'pdf' || this.uploadMode === 'html') {
      const ext = this.uploadMode === 'pdf' ? '.pdf' : '.html';
      this.selectedFiles = [...this.selectedFiles, ...files.filter(f => f.name.toLowerCase().endsWith(ext))];
    }
  }

  removeFile(index: number): void { this.selectedFiles.splice(index, 1); }

  // ── Individual Contacts ───────────────────────────────────────────────────

  addIndividualRow(): void {
    this.individualContacts.push({ email: '', name: '', company: '' });
  }

  removeIndividualRow(index: number): void {
    if (this.individualContacts.length > 1) {
      this.individualContacts.splice(index, 1);
    }
  }

  get validIndividualContacts(): IndividualContactInput[] {
    return this.individualContacts.filter(c => c.email && c.email.trim().includes('@'));
  }

  get acceptTypes(): string {
    return (this.uploadMode === 'csv' || this.uploadMode === 'raw-csv') ? '.csv' : this.uploadMode === 'pdf' ? '.pdf' : '.html';
  }

  get canProceed(): boolean {
    if (this.setupForm.invalid) return false;
    if (this.uploadMode === 'individual') {
      return this.validIndividualContacts.length > 0;
    }
    return this.selectedFiles.length > 0;
  }

  // ── Step 1: upload and get report ─────────────────────────────────────────

  upload(): void {
    if (!this.canProceed) return;

    const { campaignSelection, existingCampaignId, campaignName, templateId } = this.setupForm.value;

    const targetCampaignId = campaignSelection === 'existing' ? existingCampaignId : undefined;
    const targetCampaignName = campaignSelection === 'new' ? campaignName : undefined;
    const targetTemplateId = campaignSelection === 'new' ? templateId : undefined;

    this.step = 'uploading';

    let request$;

    if (this.uploadMode === 'individual') {
      request$ = this.svc.addIndividualContacts({
        campaignId: targetCampaignId,
        campaignName: targetCampaignName,
        templateId: targetTemplateId,
        contacts: this.validIndividualContacts
      });
    } else if (this.uploadMode === 'csv') {
      request$ = this.svc.uploadCsv(
        this.selectedFiles[0],
        targetTemplateId,
        targetCampaignName,
        targetCampaignId
      );
    } else if (this.uploadMode === 'raw-csv') {
      request$ = this.svc.extractEmailsFromRawCsv(
        this.selectedFiles,
        targetTemplateId,
        targetCampaignName,
        targetCampaignId
      );
    } else if (this.uploadMode === 'pdf') {
      request$ = this.svc.extractEmailsFromPdf(
        this.selectedFiles,
        targetTemplateId,
        targetCampaignName,
        targetCampaignId
      );
    } else {
      request$ = this.svc.extractEmailsFromHtml(
        this.selectedFiles,
        targetTemplateId,
        targetCampaignName,
        targetCampaignId
      );
    }

    request$.subscribe({
      next: (result) => {
        if (!result?.success || !result.data) {
          throw new Error('Invalid response');
        }

        this.uploadResult = result.data;
        this.totalToSend = result.data.totalParsed;
        this.step = 'report';
      },
      error: (err) => {
        console.error('Upload failed:', err);
        this.step = 'setup';
        this.snackBar.open('Operation failed. Check inputs or format.', 'Dismiss', {
          duration: 5000
        });
      }
    });
  }

  openRestrictionsDialog(): void {
    this.dialog.open(EmailRestrictionsDialogComponent, {
      width: '520px',
    });
  }

  scheduleForLater = false;
  scheduledDateTime = '';

  onScheduleToggle(): void {
    if (this.scheduleForLater) {
      const now = new Date(Date.now() + 3600_000);
      now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
      this.scheduledDateTime = now.toISOString().slice(0, 16);
    }
  }

  sendAll(): void {
    if (!this.uploadResult?.campaignId) {
      console.error("Campaign is not saved");
      return;
    }

    if (this.scheduleForLater && this.scheduledDateTime) {
      const scheduledAtMs = new Date(this.scheduledDateTime).getTime();
      this.svc.scheduleCampaign(this.uploadResult.campaignId, scheduledAtMs).subscribe({
        next: (res) => {
          this.snackBar.open(res?.data || `Campaign scheduled for ${new Date(this.scheduledDateTime).toLocaleString()}!`, 'Dismiss', { duration: 5000 });
          this.goToDashboard();
        },
        error: (err) => {
          console.error('Schedule campaign failed:', err);
          this.snackBar.open(err?.error?.message || 'Failed to schedule campaign.', 'Dismiss', { duration: 5000 });
        }
      });
      return;
    }

    this.step = 'sending';
    this.sentCount = 0;
    this.failedCount = 0;
    this.skippedCount = 0;

    this.svc.sendFromElastic(this.uploadResult?.campaignId).subscribe({
      next: () => {
        this.pollSub = interval(2500).pipe(
          startWith(0),
          switchMap(() => this.svc.getCampaignProgress(this.uploadResult!.campaignId)),
          takeWhile(res => !res.data?.isFinished, true),
        ).subscribe({
          next: res => {
            if (res?.data) {
              const p = res.data;
              this.sentCount = p.sentEmails;
              this.failedCount = p.failedEmails;
              this.skippedCount = p.skippedEmails;
              this.readyCount = p.readyEmails;
              this.totalToSend = p.totalEmails;
              if (p.isFinished) {
                this.step = 'done';
              }
            }
          },
          complete: () => {
            this.step = 'done';
          },
        });
      },
      error: (err) => {
        console.error('Dispatch emails failed:', err);
        this.step = 'report';
        this.snackBar.open('Failed to dispatch emails.', 'Dismiss', { duration: 5000 });
      },
    });
  }

  get sendProgress(): number {
    if (!this.totalToSend) return 0;
    return Math.round((this.sentCount / this.totalToSend) * 100);
  }

  goToDashboard(): void { this.router.navigate(['/email']); }
  goBack(): void { this.router.navigate(['/email']); }

  get selectedTemplate() {
    const tid = this.setupForm.value.templateId;
    return (this.templates.find(t => t.id === tid)) ?? {} as EmailTemplate;
  }

  get freshContacts(): EmailContact[] {
    return this.uploadResult?.contacts.filter(c => c.isNew) ?? [];
  }

  get existingContacts(): EmailContact[] {
    return this.uploadResult?.contacts.filter(c => !c.isNew) ?? [];
  }

  get f() { return this.setupForm.controls; }
}
