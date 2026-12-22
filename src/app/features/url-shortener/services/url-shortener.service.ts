import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  ShortenedUrl, CreateLinkRequest, UpdateLinkRequest,
  LinkAnalytics, LinkPageResponse, LinkStats, LinkStatus,
} from '../url-shortener.models';

@Injectable({ providedIn: 'root' })
export class UrlShortenerService {
  private readonly base = `${environment.linksUrl}/api/v1/links`;

  constructor(private http: HttpClient) {}

  // ── Links CRUD ────────────────────────────────────────────────────────────

  getLinks(params?: {
    status?: LinkStatus;
    tag?: string;
    search?: string;
    page?: number;
    size?: number;
  }): Observable<LinkPageResponse> {
    let p = new HttpParams();
    if (params?.status) p = p.set('status', params.status);
    if (params?.tag)    p = p.set('tag',    params.tag);
    if (params?.search) p = p.set('search', params.search);
    if (params?.page != null) p = p.set('page', String(params.page));
    if (params?.size != null) p = p.set('size', String(params.size));
    return this.http.get<LinkPageResponse>(this.base, { params: p });
  }

  getLink(id: string): Observable<ShortenedUrl> {
    return this.http.get<ShortenedUrl>(`${this.base}/${id}`);
  }

  createLink(payload: CreateLinkRequest): Observable<ShortenedUrl> {
    return this.http.post<ShortenedUrl>(this.base, payload);
  }

  updateLink(id: string, payload: UpdateLinkRequest): Observable<ShortenedUrl> {
    return this.http.patch<ShortenedUrl>(`${this.base}/${id}`, payload);
  }

  deleteLink(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }

  pauseLink(id: string): Observable<ShortenedUrl> {
    return this.http.patch<ShortenedUrl>(`${this.base}/${id}`, { status: 'PAUSED' });
  }

  resumeLink(id: string): Observable<ShortenedUrl> {
    return this.http.patch<ShortenedUrl>(`${this.base}/${id}`, { status: 'ACTIVE' });
  }

  // ── Analytics ─────────────────────────────────────────────────────────────

  getStats(): Observable<LinkStats> {
    return this.http.get<LinkStats>(`${this.base}/stats`);
  }

  getLinkAnalytics(id: string, days = 30): Observable<LinkAnalytics> {
    const p = new HttpParams().set('days', String(days));
    return this.http.get<LinkAnalytics>(`${this.base}/${id}/analytics`, { params: p });
  }

  // ── Utility ───────────────────────────────────────────────────────────────

  checkSlugAvailability(slug: string): Observable<{ available: boolean }> {
    return this.http.get<{ available: boolean }>(`${this.base}/check-slug/${slug}`);
  }

  getQrCodeUrl(id: string, size = 300): string {
    return `${this.base}/${id}/qr?size=${size}`;
  }

  exportLinksCsv(params?: { status?: string; tag?: string; search?: string }): Observable<Blob> {
    let p = new HttpParams();
    if (params?.status) p = p.set('status', params.status);
    if (params?.tag)    p = p.set('tag', params.tag);
    if (params?.search) p = p.set('search', params.search);
    return this.http.get(`${this.base}/export`, { params: p, responseType: 'blob' });
  }

  verifyPassword(id: string, password: string): Observable<{ valid: boolean }> {
    return this.http.post<{ valid: boolean }>(`${this.base}/${id}/verify-password`, { password });
  }
}
