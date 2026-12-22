import { Component, Inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators, AbstractControl, AsyncValidatorFn } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { Observable, of, timer } from 'rxjs';
import { switchMap, map, catchError } from 'rxjs/operators';

import { UrlShortenerService } from '../services/url-shortener.service';
import { ShortenedUrl } from '../url-shortener.models';

@Component({
  selector: 'app-create-link-dialog',
  standalone: true,
  imports: [
    CommonModule, ReactiveFormsModule, MatDialogModule,
    MatIconModule, MatButtonModule,
    MatProgressSpinnerModule, MatSnackBarModule,
  ],
  templateUrl: './create-link-dialog.component.html',
  styleUrls: ['./create-link-dialog.component.scss'],
})
export class CreateLinkDialogComponent implements OnInit {
  form!: FormGroup;
  saving      = false;
  isEdit      = false;
  showAdvanced = false;

  constructor(
    private fb: FormBuilder,
    private dialogRef: MatDialogRef<CreateLinkDialogComponent>,
    private svc: UrlShortenerService,
    private snackBar: MatSnackBar,
    @Inject(MAT_DIALOG_DATA) public data: { link?: ShortenedUrl },
  ) {}

  ngOnInit(): void {
    this.isEdit = !!this.data.link;

    this.form = this.fb.group({
      originalUrl: [
        this.data.link?.originalUrl ?? '',
        [Validators.required, Validators.pattern(/^https?:\/\/.+/)],
      ],
      title:     [this.data.link?.title     ?? '', [Validators.required, Validators.maxLength(80)]],
      shortCode: [
        this.data.link?.shortCode ?? '',
        [Validators.pattern(/^[a-zA-Z0-9_-]{3,30}$/)],
        this.isEdit ? [] : [this.slugAvailabilityValidator()],
      ],
      tag:       [this.data.link?.tag       ?? ''],
      expiresAt: [this.data.link?.expiresAt ? this.data.link.expiresAt.substring(0, 10) : ''],
      maxClicks: [this.data.link?.maxClicks ?? null, [Validators.min(1)]],
      password:  [''],
      iosUrl:    [this.data.link?.iosUrl ?? ''],
      androidUrl:[this.data.link?.androidUrl ?? ''],
      geoRulesJson:[this.data.link?.geoRulesJson ?? ''],
      ogTitle:   [this.data.link?.ogTitle ?? ''],
      ogDescription:[this.data.link?.ogDescription ?? ''],
      ogImage:   [this.data.link?.ogImage ?? ''],
      utmSource: [''],
      utmMedium: [''],
      utmCampaign: [''],
    });
  }

  applyUtmTags(): void {
    const orig = this.form.get('originalUrl')?.value?.trim();
    if (!orig) return;
    try {
      const url = new URL(orig);
      const src = this.form.get('utmSource')?.value?.trim();
      const med = this.form.get('utmMedium')?.value?.trim();
      const cmp = this.form.get('utmCampaign')?.value?.trim();
      if (src) url.searchParams.set('utm_source', src);
      if (med) url.searchParams.set('utm_medium', med);
      if (cmp) url.searchParams.set('utm_campaign', cmp);
      this.form.patchValue({ originalUrl: url.toString() });
      this.snackBar.open('UTM parameters applied to URL!', undefined, { duration: 2500 });
    } catch (e) {
      this.snackBar.open('Invalid URL to attach UTM tags.', 'Dismiss', { duration: 3000 });
    }
  }

  private slugAvailabilityValidator(): AsyncValidatorFn {
    return (ctrl: AbstractControl): Observable<{ taken: true } | null> => {
      if (!ctrl.value) return of(null);
      return timer(500).pipe(
        switchMap(() => this.svc.checkSlugAvailability(ctrl.value)),
        // map(res => res.available ? null : { taken: true })
        map(res => null),
        catchError(() => of(null)),
      );
    };
  }

  save(): void {
    if (this.form.invalid || this.saving) return;
    this.saving = true;
    const v = this.form.value;

    const req$ = this.isEdit
      ? this.svc.updateLink(this.data.link!.id, {
          title:     v.title.trim(),
          tag:       v.tag?.trim() || undefined,
          expiresAt: v.expiresAt || undefined,
          maxClicks: v.maxClicks ? Number(v.maxClicks) : undefined,
          password:  v.password?.trim() || undefined,
          iosUrl:    v.iosUrl?.trim() || undefined,
          androidUrl:v.androidUrl?.trim() || undefined,
          geoRulesJson:v.geoRulesJson?.trim() || undefined,
          ogTitle:   v.ogTitle?.trim() || undefined,
          ogDescription:v.ogDescription?.trim() || undefined,
          ogImage:   v.ogImage?.trim() || undefined,
        })
      : this.svc.createLink({
          originalUrl: v.originalUrl.trim(),
          title:       v.title.trim(),
          shortCode:   v.shortCode?.trim() || undefined,
          tag:         v.tag?.trim() || undefined,
          expiresAt:   v.expiresAt || undefined,
          maxClicks:   v.maxClicks ? Number(v.maxClicks) : undefined,
          password:    v.password?.trim() || undefined,
          iosUrl:      v.iosUrl?.trim() || undefined,
          androidUrl:  v.androidUrl?.trim() || undefined,
          geoRulesJson:v.geoRulesJson?.trim() || undefined,
          ogTitle:     v.ogTitle?.trim() || undefined,
          ogDescription:v.ogDescription?.trim() || undefined,
          ogImage:     v.ogImage?.trim() || undefined,
        });

    req$.subscribe({
      next: (result) => {
        this.saving = false;
        this.snackBar.open(
          this.isEdit ? 'Link updated' : 'Link created',
          undefined, { duration: 3000 }
        );
        this.dialogRef.close(result);
      },
      error: (err) => {
        this.saving = false;
        const msg = err.status === 409
          ? 'That short code is already taken.'
          : 'Failed to save link.';
        this.snackBar.open(msg, 'Dismiss', { duration: 5000 });
      },
    });
  }

  close(): void { this.dialogRef.close(); }

  get f() { return this.form.controls; }
}
