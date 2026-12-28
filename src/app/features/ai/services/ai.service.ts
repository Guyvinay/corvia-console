import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  AiConversation, AiMessage, SearchResponse, AiModelOption,
  McpStatusResponse, KbCollection, KbCollectionRequest,
  KbDocument, UpdateKbDocumentRequest, ChunkPageResponse,
  KbChunk, UpdateChunkRequest,
} from '../models/ai.models';

@Injectable({ providedIn: 'root' })
export class AiService {

  private readonly base = `${environment.aiUrl}/api/v1`;

  constructor(private http: HttpClient) {}

  // ── Semantic & Hybrid search ─────────────────────────────────────────────

  search(query: string, types?: string[], collectionIds?: string[], limit = 20): Observable<SearchResponse> {
    let params = new HttpParams().set('q', query).set('limit', limit);
    if (types?.length) params = params.set('types', types.join(','));
    if (collectionIds?.length) params = params.set('collectionIds', collectionIds.join(','));
    return this.http.get<SearchResponse>(`${this.base}/search`, { params });
  }

  // ── Conversation management ──────────────────────────────────────────────

  getAvailableModels(): Observable<AiModelOption[]> {
    return this.http.get<AiModelOption[]>(`${this.base}/assistant/models`);
  }

  listConversations(id: number | string): Observable<AiConversation[]> {
    return this.http.get<AiConversation[]>(`${this.base}/assistant/conversations/${id}`);
  }

  getMessages(conversationId: string): Observable<AiMessage[]> {
    return this.http.get<AiMessage[]>(
      `${this.base}/assistant/conversations/${conversationId}/messages`
    );
  }

  deleteConversation(conversationId: string): Observable<void> {
    return this.http.delete<void>(
      `${this.base}/assistant/conversations/${conversationId}`
    );
  }

  // ── Enterprise Knowledge Base ────────────────────────────────────────────

  listCollections(): Observable<KbCollection[]> {
    return this.http.get<KbCollection[]>(`${this.base}/knowledge/collections`);
  }

  createCollection(req: KbCollectionRequest): Observable<KbCollection> {
    return this.http.post<KbCollection>(`${this.base}/knowledge/collections`, req);
  }

  updateCollection(id: string, req: KbCollectionRequest): Observable<KbCollection> {
    return this.http.put<KbCollection>(`${this.base}/knowledge/collections/${id}`, req);
  }

  deleteCollection(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/knowledge/collections/${id}`);
  }

  listDocuments(collectionId?: string): Observable<KbDocument[]> {
    let params = new HttpParams();
    if (collectionId) params = params.set('collectionId', collectionId);
    return this.http.get<KbDocument[]>(`${this.base}/knowledge/documents`, { params });
  }

  uploadDocument(formData: FormData): Observable<KbDocument> {
    return this.http.post<KbDocument>(`${this.base}/knowledge/documents`, formData);
  }

  updateDocument(id: string, req: UpdateKbDocumentRequest): Observable<KbDocument> {
    return this.http.put<KbDocument>(`${this.base}/knowledge/documents/${id}`, req);
  }

  reindexDocument(id: string): Observable<KbDocument> {
    return this.http.post<KbDocument>(`${this.base}/knowledge/documents/${id}/reindex`, {});
  }

  downloadDocument(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/knowledge/documents/${id}/download`, { responseType: 'blob' });
  }

  deleteDocument(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/knowledge/documents/${id}`);
  }

  getDocumentChunks(docId: string, q?: string, page = 0, size = 20): Observable<ChunkPageResponse> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (q?.trim()) params = params.set('q', q.trim());
    return this.http.get<ChunkPageResponse>(`${this.base}/knowledge/documents/${docId}/chunks`, { params });
  }

  updateDocumentChunk(docId: string, chunkId: string, req: UpdateChunkRequest): Observable<KbChunk> {
    return this.http.put<KbChunk>(`${this.base}/knowledge/documents/${docId}/chunks/${chunkId}`, req);
  }

  deleteDocumentChunk(docId: string, chunkId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/knowledge/documents/${docId}/chunks/${chunkId}`);
  }

  // ── MCP status & tool discovery ──────────────────────────────────────────

  getMcpStatus(): Observable<McpStatusResponse> {
    return this.http.get<McpStatusResponse>(`${this.base}/mcp/status`);
  }

  refreshMcp(): Observable<McpStatusResponse> {
    return this.http.post<McpStatusResponse>(`${this.base}/mcp/refresh`, {});
  }

  getResources(): Observable<{ resources: Record<string, import('../models/ai.models').McpResourceItem[]> }> {
    return this.http.get<{ resources: Record<string, import('../models/ai.models').McpResourceItem[]> }>(`${this.base}/assistant/resources`);
  }

  readResource(serverName: string, uri: string): Observable<{ serverName: string; uri: string; content: string }> {
    return this.http.get<{ serverName: string; uri: string; content: string }>(`${this.base}/assistant/resources/read`, {
      params: { serverName, uri }
    });
  }

  getAuditLogs(page: number = 0, size: number = 20): Observable<import('../models/ai.models').AuditLogPage> {
    return this.http.get<import('../models/ai.models').AuditLogPage>(`${this.base}/assistant/audit-logs`, {
      params: { page, size }
    });
  }

  triggerHealthMonitor(): Observable<any> {
    return this.http.post<any>(`${this.base}/assistant/monitor/run`, {});
  }

  getHealthMonitorStatus(): Observable<any> {
    return this.http.get<any>(`${this.base}/assistant/monitor/status`);
  }
}
