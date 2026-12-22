import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  McpServerRegistration,
  CreateMcpServerRequest,
  UpdateMcpServerRequest,
  TestConnectionRequest,
  TestConnectionResponse
} from '../settings.models';

@Injectable({ providedIn: 'root' })
export class McpServerService {
  private readonly baseUrl = `${environment.aiUrl}/api/v1/mcp/servers`;

  constructor(private http: HttpClient) {}

  getAllServers(): Observable<McpServerRegistration[]> {
    return this.http.get<McpServerRegistration[]>(this.baseUrl);
  }

  getServerById(id: string): Observable<McpServerRegistration> {
    return this.http.get<McpServerRegistration>(`${this.baseUrl}/${id}`);
  }

  createServer(request: CreateMcpServerRequest): Observable<McpServerRegistration> {
    return this.http.post<McpServerRegistration>(this.baseUrl, request);
  }

  updateServer(id: string, request: UpdateMcpServerRequest): Observable<McpServerRegistration> {
    return this.http.put<McpServerRegistration>(`${this.baseUrl}/${id}`, request);
  }

  toggleServer(id: string): Observable<McpServerRegistration> {
    return this.http.patch<McpServerRegistration>(`${this.baseUrl}/${id}/toggle`, {});
  }

  deleteServer(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }

  syncServer(id: string): Observable<McpServerRegistration> {
    return this.http.post<McpServerRegistration>(`${this.baseUrl}/${id}/sync`, {});
  }

  testConnection(request: TestConnectionRequest): Observable<TestConnectionResponse> {
    return this.http.post<TestConnectionResponse>(`${this.baseUrl}/test-connection`, request);
  }
}
