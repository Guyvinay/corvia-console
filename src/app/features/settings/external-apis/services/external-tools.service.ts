import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import {
  CreateToolConnectionRequest,
  ExternalToolConnectionDto,
  ExternalToolDto,
  OpenApiPreviewResponse,
  SaveExternalToolRequest,
  ToolTestResponse,
} from '../models/external-tool.models';

@Injectable({ providedIn: 'root' })
export class ExternalToolsService {
  private readonly base = `${environment.aiUrl}/api/v1/tools`;

  constructor(private http: HttpClient) {}

  listConnections(): Observable<ExternalToolConnectionDto[]> {
    return this.http.get<ExternalToolConnectionDto[]>(`${this.base}/connections`);
  }

  createConnection(req: CreateToolConnectionRequest): Observable<ExternalToolConnectionDto> {
    return this.http.post<ExternalToolConnectionDto>(`${this.base}/connections`, req);
  }

  updateConnection(id: string, req: Partial<CreateToolConnectionRequest>): Observable<ExternalToolConnectionDto> {
    return this.http.put<ExternalToolConnectionDto>(`${this.base}/connections/${id}`, req);
  }

  toggleConnection(id: string): Observable<ExternalToolConnectionDto> {
    return this.http.patch<ExternalToolConnectionDto>(`${this.base}/connections/${id}/toggle`, {});
  }

  deleteConnection(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/connections/${id}`);
  }

  previewOpenApi(payload: { specUrl?: string; specContent?: string; connectionKey?: string }): Observable<OpenApiPreviewResponse> {
    return this.http.post<OpenApiPreviewResponse>(`${this.base}/openapi/preview`, payload);
  }

  importTools(connectionId: string, tools: SaveExternalToolRequest[]): Observable<ExternalToolDto[]> {
    return this.http.post<ExternalToolDto[]>(`${this.base}/connections/${connectionId}/import`, tools);
  }

  addTool(connectionId: string, tool: SaveExternalToolRequest): Observable<ExternalToolDto> {
    return this.http.post<ExternalToolDto>(`${this.base}/connections/${connectionId}/tools`, tool);
  }

  updateTool(toolId: string, req: Partial<SaveExternalToolRequest>): Observable<ExternalToolDto> {
    return this.http.put<ExternalToolDto>(`${this.base}/items/${toolId}`, req);
  }

  toggleTool(toolId: string): Observable<ExternalToolDto> {
    return this.http.patch<ExternalToolDto>(`${this.base}/items/${toolId}/toggle`, {});
  }

  deleteTool(toolId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/items/${toolId}`);
  }

  testTool(toolId: string, args: Record<string, any>, userToken?: string): Observable<ToolTestResponse> {
    return this.http.post<ToolTestResponse>(`${this.base}/items/${toolId}/test`, {
      arguments: args,
      userToken: userToken || undefined,
    });
  }
}
