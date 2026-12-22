import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { debounceTime } from 'rxjs/operators';
import { forkJoin } from 'rxjs';

import { EmailSenderService } from '../services/email-sender.service';
import { AttachmentRef, CreateTemplateRequest, EmailTemplate } from '../email-sender.models';

@Component({
  selector: 'app-templates',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule,
    MatIconModule, MatButtonModule,
    MatProgressSpinnerModule, MatSnackBarModule,
    MatTooltipModule,
  ],
  templateUrl: './templates.component.html',
  styleUrls: ['./templates.component.scss'],
})
export class TemplatesComponent implements OnInit {
  templates: EmailTemplate[]       = [];
  selectedTemplate: EmailTemplate | null = null;
  loading   = true;
  saving    = false;
  creating  = false;   // true = new template form visible

  isCollapsed = false;
  listWidth = 260;
  isResizing = false;

  readonly MIN_WIDTH = 180;
  readonly MAX_WIDTH = 400;
  readonly DEFAULT_WIDTH = 260;
  readonly COLLAPSED_WIDTH = 56;

  private startX = 0;
  private startWidth = 0;

  templateForm!: FormGroup;
  previewHtml = '';
  safePreviewHtml: SafeHtml = '';
  previewSubject = '';
  detectedVars: string[] = [];

  editorMode: 'code' | 'visual' = 'code';

  selectedFiles: File[] = [];
  uploadedAttachments: AttachmentRef[] = [];
  dragOver = false;

  readonly SYSTEM_CATEGORIES = [
    { key: 'CUSTOM', label: 'Custom / Unassigned' },
    { key: 'TENANT_REQUEST_RECEIVED', label: 'Tenant Request Received (User Email)' },
    { key: 'TENANT_APPROVED_WELCOME', label: 'Tenant Approved & Welcome (Login Credentials)' },
    { key: 'TENANT_REJECTED', label: 'Tenant Registration Rejected (User Email)' },
    { key: 'TENANT_REGISTRATION_REQUEST', label: 'Tenant Registration Request (Admin Notification)' },
    { key: 'PASSWORD_RESET', label: 'Password Reset OTP / Link' },
    { key: 'USER_REGISTRATION', label: 'User Registration Welcome' },
    { key: 'GENERAL_CAMPAIGN', label: 'General / Marketing Campaign' },
  ];

  readonly SYSTEM_VARIABLES = [
    'contactName', 'organizationName', 'slug', 'contactEmail',
    'adminPassword', 'comments', 'resetLink', 'token',
    'name', 'email', 'company'
  ];

  // Sample data for live preview substitution
  sampleData: Record<string, string> = {
    name:             'John Smith',
    email:            'john@example.com',
    company:          'Acme Corp',
    contactName:      'John Doe',
    organizationName: 'Acme Technologies',
    slug:             'acme-tech',
    contactEmail:     'john@acme.corp',
    adminPassword:    'P@ssw0rd123!',
    comments:         'All requirements met.',
    resetLink:        'https://app.corvia.io/reset-password?token=xyz123',
    token:            'xyz123',
    plan:             'Standard',
    website:          'https://acme.corp',
    description:      'Custom forms and survey automation',
  };

  constructor(
    private fb: FormBuilder,
    private svc: EmailSenderService,
    private router: Router,
    private snackBar: MatSnackBar,
    private sanitizer: DomSanitizer,
  ) {}

  ngOnInit(): void {
    const savedCollapsed = localStorage.getItem('corvia_email_templates_collapsed');
    if (savedCollapsed !== null) {
      this.isCollapsed = savedCollapsed === 'true';
    }

    const savedWidth = localStorage.getItem('corvia_email_templates_width');
    if (savedWidth !== null) {
      const w = parseInt(savedWidth, 10);
      if (!isNaN(w) && w >= this.MIN_WIDTH && w <= this.MAX_WIDTH) {
        this.listWidth = w;
      }
    }

    this.buildForm();
    this.loadTemplates();
  }

  toggleCollapse(): void {
    this.isCollapsed = !this.isCollapsed;
    localStorage.setItem('corvia_email_templates_collapsed', String(this.isCollapsed));
  }

  onResizeStart(event: MouseEvent): void {
    if (this.isCollapsed) return;
    event.preventDefault();
    event.stopPropagation();
    this.isResizing = true;
    this.startX = event.clientX;
    this.startWidth = this.listWidth;

    const onMouseMove = (e: MouseEvent) => {
      if (!this.isResizing) return;
      const deltaX = e.clientX - this.startX;
      let newWidth = this.startWidth + deltaX;

      if (newWidth < 130) {
        this.isCollapsed = true;
        localStorage.setItem('corvia_email_templates_collapsed', 'true');
        onMouseUp();
        return;
      }

      newWidth = Math.max(this.MIN_WIDTH, Math.min(this.MAX_WIDTH, newWidth));
      this.listWidth = newWidth;
    };

    const onMouseUp = () => {
      if (!this.isResizing) return;
      this.isResizing = false;
      localStorage.setItem('corvia_email_templates_width', String(this.listWidth));
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  }

  resetWidth(event: MouseEvent): void {
    event.preventDefault();
    this.listWidth = this.DEFAULT_WIDTH;
    this.isCollapsed = false;
    localStorage.setItem('corvia_email_templates_width', String(this.DEFAULT_WIDTH));
    localStorage.setItem('corvia_email_templates_collapsed', 'false');
  }

  private buildForm(t?: EmailTemplate): void {
    this.templateForm = this.fb.group({
      name:     [t?.name     ?? '', [Validators.required, Validators.maxLength(60)]],
      category: [t?.category ?? 'CUSTOM'],
      subject:  [t?.subject  ?? '', [Validators.required, Validators.maxLength(120)]],
      bodyHtml: [t?.bodyHtml ?? '', Validators.required],
    });

    // Live variable detection + preview on bodyHtml change
    this.templateForm.get('bodyHtml')!.valueChanges
      .pipe(debounceTime(300))
      .subscribe(body => {
        this.detectedVars = this.extractVars(body ?? '');
        this.updatePreview();
        this.syncVisualContent();
      });

    this.templateForm.get('subject')!.valueChanges
      .pipe(debounceTime(300))
      .subscribe(() => this.updatePreview());

    // Initial preview
    if (t) {
      this.detectedVars = this.extractVars(t.bodyHtml);
      this.updatePreview();
    }
  }

  private loadTemplates(): void {
    this.loading = true;
    this.svc.getTemplates().subscribe({
      next: t => { 
        if (t.success) {
          this.templates = t.data.content;
          this.loading = false;
        }
      },
      error: () => { this.loading = false; },
    });
  }

  // ── Mode Switcher & Formatting Controls ──────────────────────────────────

  setEditorMode(mode: 'code' | 'visual'): void {
    this.editorMode = mode;
    if (mode === 'visual') {
      setTimeout(() => this.syncVisualContent());
    }
  }

  private syncVisualContent(): void {
    if (this.editorMode === 'visual') {
      const el = document.getElementById('visual-editor-container');
      if (el && el.innerHTML !== this.templateForm.get('bodyHtml')?.value) {
        el.innerHTML = this.templateForm.get('bodyHtml')?.value || '';
      }
    }
  }

  onVisualInput(event: Event): void {
    const el = event.target as HTMLElement;
    this.templateForm.get('bodyHtml')?.setValue(el.innerHTML, { emitEvent: false });
    this.detectedVars = this.extractVars(el.innerHTML);
    this.updatePreview();
  }

  execFormat(command: string, value?: string): void {
    document.execCommand(command, false, value);
    const el = document.getElementById('visual-editor-container');
    if (el) {
      this.templateForm.get('bodyHtml')?.setValue(el.innerHTML, { emitEvent: true });
    }
  }

  insertVariable(varName: string): void {
    const varTag = `{{${varName}}}`;
    if (this.editorMode === 'code') {
      const textarea = document.getElementById('body-editor-textarea') as HTMLTextAreaElement;
      if (textarea) {
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const val = textarea.value;
        const newVal = val.substring(0, start) + varTag + val.substring(end);
        textarea.value = newVal;
        textarea.selectionStart = textarea.selectionEnd = start + varTag.length;
        this.templateForm.get('bodyHtml')?.setValue(newVal, { emitEvent: true });
      } else {
        const current = this.templateForm.get('bodyHtml')?.value || '';
        this.templateForm.get('bodyHtml')?.setValue(current + ' ' + varTag, { emitEvent: true });
      }
    } else {
      this.execFormat('insertText', varTag);
    }
  }

  // ── Extract {{variable}} from body ─────────────────────────────────────

  private extractVars(body: string): string[] {
    const matches = body.matchAll(/\{\{(\s*[\w.]+\s*)\}\}/g);
    const vars = [...matches].map(m => m[1].trim());
    return [...new Set(vars)];
  }

  // ── Live preview ───────────────────────────────────────────────────────

  private updatePreview(): void {
    const body    = this.templateForm.get('bodyHtml')?.value ?? '';
    const subject = this.templateForm.get('subject')?.value  ?? '';

    // Ensure all detected vars have a sample value
    this.detectedVars.forEach(v => {
      if (!this.sampleData[v]) this.sampleData[v] = `[${v}]`;
    });

    let pBody = body;
    let pSubject = subject;
    Object.entries(this.sampleData).forEach(([k, v]) => {
      const regex = new RegExp(`\\{\\{\\s*${k}\\s*\\}\\}`, 'g');
      pBody = pBody.replace(regex, v);
      pSubject = pSubject.replace(regex, v);
    });

    this.previewHtml = pBody;
    this.safePreviewHtml = this.sanitizer.bypassSecurityTrustHtml(pBody);
    this.previewSubject = pSubject;
  }

  setSampleValue(varName: string, value: string): void {
    this.sampleData[varName] = value;
    this.updatePreview();
  }

  // ── Select / new ───────────────────────────────────────────────────────

  selectTemplate(t: EmailTemplate): void {
    this.selectedFiles = [];
    this.uploadedAttachments = [];
    this.selectedTemplate = t;
    this.creating = false;
    this.buildForm(t);
    if (t.attachmentIds?.length) {
      this.loadAttachments(t.id);
    }
  }

  loadAttachments(templateId: string): void {
    this.svc.getAttachmentsByTemplate(templateId)
      .subscribe({
        next: (res) => {
          this.uploadedAttachments = res.data;
        },
        error: () => {
          this.snackBar.open('Failed to load attachments', 'Dismiss', { duration: 3000 });
        }
      });
  }

  startNew(): void {
    this.selectedFiles = [];
    this.uploadedAttachments = [];
    this.selectedTemplate = null;
    this.creating = true;
    this.buildForm();
  }

  // ── Save / delete ──────────────────────────────────────────────────────

  save(): void {
    if (this.templateForm.invalid || this.saving) return;
    this.saving = true;

    const v = this.templateForm.value;
    const payload = {
      name:     v.name.trim(),
      category: v.category,
      subject:  v.subject.trim(),
      bodyHtml: v.bodyHtml.trim(),
      variables: this.extractVars(v.bodyHtml),
      attachmentIds: this.uploadedAttachments.map(a => a.id)
    } as CreateTemplateRequest;

    const req$ = this.selectedTemplate
      ? this.svc.updateTemplate(this.selectedTemplate.id, payload)
      : this.svc.createTemplate(payload);

    req$.subscribe({
      next: result => {
        this.saving = false;

        if (this.selectedTemplate) {
          this.templates = this.templates.map(t =>
            t.id === result.data.id ? result.data : t
          );
          this.selectedTemplate = result.data;
        } else {
          this.templates = [result.data, ...this.templates];
          this.selectedTemplate = result.data;
          this.creating = false;
        }

        // reset attachments after save
        this.uploadedAttachments = [];
        this.selectedFiles = [];

        this.snackBar.open(
          'Template saved successfully',
          undefined,
          { duration: 3000 }
        );
      },
      error: (error) => {
        console.error("Error: ", error);
        this.saving = false;
        this.snackBar.open('Failed to save template.', 'Dismiss', { duration: 4000 });
      },
    });
  }

  deleteTemplate(t: EmailTemplate, event?: Event): void {
    if (event) event.stopPropagation();
    if (!confirm(`Are you sure you want to delete template "${t.name}"?`)) return;

    this.svc.deleteTemplate(t.id).subscribe({
      next: () => {
        this.templates = this.templates.filter(x => x.id !== t.id);
        if (this.selectedTemplate?.id === t.id) {
          this.selectedTemplate = null;
          this.creating = false;
        }
        this.snackBar.open('Template deleted successfully', 'Dismiss', { duration: 3000 });
      },
      error: (err) => {
        console.error('Failed to delete template:', err);
        this.snackBar.open('Failed to delete template.', 'Dismiss', { duration: 4000 });
      },
    });
  }

  goBack(): void { this.router.navigate(['/email']); }

  get f() { return this.templateForm.controls; }
  get isEditing(): boolean { return !!this.selectedTemplate || this.creating; }

  uploadFiles(): void {
    if (!this.selectedFiles.length) return;

    const uploads = this.selectedFiles.map(file =>
      this.svc.uploadAttachment(file)
    );

    forkJoin(uploads).subscribe({
      next: (responses) => {
        const newAttachments = responses
          .filter(r => r.success)
          .map(r => r.data);

        this.uploadedAttachments.push(...newAttachments);
        this.selectedFiles = [];

        this.snackBar.open(
          `${newAttachments.length} file(s) uploaded`,
          undefined,
          { duration: 3000 }
        );
      },
      error: (error) => {
        console.error("Error: ", error);
        this.snackBar.open('Upload failed', 'Dismiss', { duration: 4000 });
      }
    });
  }

  onFileInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files) {
      this.addFiles(Array.from(input.files));
    }
    input.value = '';
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragOver = false;

    if (event.dataTransfer?.files) {
      this.addFiles(Array.from(event.dataTransfer.files));
    }
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragOver = true;
  }

  onDragLeave(): void {
    this.dragOver = false;
  }

  private addFiles(files: File[]): void {
    const allowedTypes = [
      'application/pdf',
      'image/png',
      'image/jpeg',
      'text/html'
    ];

    const validFiles = files.filter(f =>
      allowedTypes.includes(f.type)
    );

    this.selectedFiles = [
      ...this.selectedFiles,
      ...validFiles
    ];
  }

  removeFile(index: number): void {
    this.selectedFiles.splice(index, 1);
  }

  removeUploadedAttachment(index: number): void {
    this.uploadedAttachments.splice(index, 1);
  }
}
