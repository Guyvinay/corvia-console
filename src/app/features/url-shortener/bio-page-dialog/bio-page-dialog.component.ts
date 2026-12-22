import { Component, Inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, FormArray, Validators } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import { BioPageService } from '../services/bio-page.service';
import { BioLinkItem, BioPage } from '../bio-page.models';

@Component({
  selector: 'app-bio-page-dialog',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule, MatDialogModule,
    MatIconModule, MatButtonModule,
    MatProgressSpinnerModule, MatSnackBarModule,
  ],
  templateUrl: './bio-page-dialog.component.html',
  styleUrls: ['./bio-page-dialog.component.scss'],
})
export class BioPageDialogComponent implements OnInit {
  form!: FormGroup;
  saving = false;
  isEdit = false;

  themes = [
    { value: 'PURPLE', label: 'Purple Elegance', bg: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' },
    { value: 'DARK', label: 'Dark Mode', bg: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)' },
    { value: 'OCEAN', label: 'Ocean Blue', bg: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)' },
    { value: 'MINIMAL', label: 'Minimalist White', bg: '#f8fafc' },
  ];

  constructor(
    private fb: FormBuilder,
    private dialogRef: MatDialogRef<BioPageDialogComponent>,
    private bioSvc: BioPageService,
    private snackBar: MatSnackBar,
    @Inject(MAT_DIALOG_DATA) public data: { bioPage?: BioPage },
  ) {}

  ngOnInit(): void {
    this.isEdit = !!this.data.bioPage;

    let existingLinks: BioLinkItem[] = [];
    if (this.data.bioPage?.linksJson) {
      try {
        existingLinks = JSON.parse(this.data.bioPage.linksJson);
      } catch (e) {}
    }
    if (existingLinks.length === 0) {
      existingLinks = [
        { title: 'My Portfolio', url: 'https://example.com' },
        { title: 'Contact Me', url: 'mailto:contact@example.com' },
      ];
    }

    let socialObj: any = {};
    if (this.data.bioPage?.socialLinksJson) {
      try { socialObj = JSON.parse(this.data.bioPage.socialLinksJson); } catch (e) {}
    }

    let initialSkills = '';
    if (this.data.bioPage?.skillsJson) {
      try {
        const arr: string[] = JSON.parse(this.data.bioPage.skillsJson);
        initialSkills = arr.join(', ');
      } catch (e) {}
    }

    this.form = this.fb.group({
      profileName: [this.data.bioPage?.profileName ?? '', [Validators.required]],
      jobTitle:    [this.data.bioPage?.jobTitle ?? ''],
      company:     [this.data.bioPage?.company ?? ''],
      location:    [this.data.bioPage?.location ?? ''],
      slug:        [this.data.bioPage?.slug ?? '', [Validators.pattern(/^[a-zA-Z0-9_-]{3,30}$/)]],
      bioText:     [this.data.bioPage?.bioText ?? ''],
      avatarUrl:   [this.data.bioPage?.avatarUrl ?? ''],
      coverBannerUrl: [this.data.bioPage?.coverBannerUrl ?? ''],
      skillsText:  [initialSkills],
      theme:       [this.data.bioPage?.theme ?? 'PURPLE'],
      githubUrl:   [socialObj.github ?? ''],
      twitterUrl:  [socialObj.twitter ?? ''],
      linkedinUrl: [socialObj.linkedin ?? ''],
      emailUrl:    [socialObj.email ?? ''],
      links:       this.fb.array(existingLinks.map(l => this.createLinkGroup(l.title, l.url))),
    });
  }

  getSkillsArray(): string[] {
    const raw = this.form?.get('skillsText')?.value ?? '';
    return raw.split(',').map((s: string) => s.trim()).filter((s: string) => s.length > 0);
  }

  getThemeBackground(theme: string): string {
    const t = this.themes.find(item => item.value === theme);
    return t ? t.bg : 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
  }

  get linksArray(): FormArray {
    return this.form.get('links') as FormArray;
  }

  createLinkGroup(title = '', url = ''): FormGroup {
    return this.fb.group({
      title: [title, Validators.required],
      url:   [url, [Validators.required, Validators.pattern(/^https?:\/\/.+|^mailto:.+/)]],
    });
  }

  addLink(): void {
    this.linksArray.push(this.createLinkGroup());
  }

  removeLink(index: number): void {
    if (this.linksArray.length > 1) {
      this.linksArray.removeAt(index);
    }
  }

  save(): void {
    if (this.form.invalid || this.saving) return;
    this.saving = true;
    const v = this.form.value;

    const socialLinks: any = {};
    if (v.githubUrl?.trim()) socialLinks.github = v.githubUrl.trim();
    if (v.twitterUrl?.trim()) socialLinks.twitter = v.twitterUrl.trim();
    if (v.linkedinUrl?.trim()) socialLinks.linkedin = v.linkedinUrl.trim();
    if (v.emailUrl?.trim()) socialLinks.email = v.emailUrl.trim();

    const skillsArr = this.getSkillsArray();

    const req = {
      profileName: v.profileName.trim(),
      jobTitle:    v.jobTitle?.trim() || undefined,
      company:     v.company?.trim() || undefined,
      location:    v.location?.trim() || undefined,
      slug:        v.slug?.trim() || undefined,
      bioText:     v.bioText?.trim() || undefined,
      avatarUrl:   v.avatarUrl?.trim() || undefined,
      coverBannerUrl: v.coverBannerUrl?.trim() || undefined,
      theme:       v.theme,
      linksJson:   JSON.stringify(v.links),
      socialLinksJson: Object.keys(socialLinks).length > 0 ? JSON.stringify(socialLinks) : undefined,
      skillsJson:  skillsArr.length > 0 ? JSON.stringify(skillsArr) : undefined,
    };

    const req$ = this.isEdit
      ? this.bioSvc.updateBioPage(this.data.bioPage!.id, req)
      : this.bioSvc.createBioPage(req);

    req$.subscribe({
      next: (result) => {
        this.saving = false;
        this.snackBar.open(this.isEdit ? 'Bio page updated' : 'Bio page created!', undefined, { duration: 3000 });
        this.dialogRef.close(result);
      },
      error: (err) => {
        this.saving = false;
        const msg = err.status === 409 ? 'That Bio slug is already in use.' : 'Failed to save Bio page.';
        this.snackBar.open(msg, 'Dismiss', { duration: 4000 });
      },
    });
  }

  close(): void {
    this.dialogRef.close();
  }
}
