import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface TenantSecuritySettings {
  tenantId?: string;
  accessTokenExpiryMinutes: number;
  refreshTokenExpiryMinutes: number;
  enableTokenRotation: boolean;
  updatedBy?: string;
  updatedAt?: string;
}

@Injectable({ providedIn: 'root' })
export class TenantSecurityService {
  private readonly baseUrl = `${environment.authUrl}/api/v1/security/settings`;

  constructor(private http: HttpClient) {}

  getSecuritySettings(): Observable<TenantSecuritySettings> {
    return this.http.get<TenantSecuritySettings>(this.baseUrl);
  }

  updateSecuritySettings(settings: TenantSecuritySettings): Observable<TenantSecuritySettings> {
    return this.http.put<TenantSecuritySettings>(this.baseUrl, settings);
  }
}
