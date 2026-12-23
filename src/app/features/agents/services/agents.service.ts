import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AiMessage } from '../../ai/models/ai.models';
import {
  AgentApiKeyDto,
  AgentConversationSummary,
  AgentDto,
  AgentToolOption,
  CreateAgentKeyRequest,
  CreateAgentRequest,
  GeneratedAgentKeyResponse,
  UpdateAgentRequest,
} from '../models/agent.models';

@Injectable({ providedIn: 'root' })
export class AgentsService {
  private readonly base = `${environment.aiUrl}/api/v1/agents`;

  constructor(private http: HttpClient) {}

  listAgents(): Observable<AgentDto[]> {
    return this.http.get<AgentDto[]>(this.base);
  }

  getAgent(id: string): Observable<AgentDto> {
    return this.http.get<AgentDto>(`${this.base}/${id}`);
  }

  createAgent(req: CreateAgentRequest): Observable<AgentDto> {
    return this.http.post<AgentDto>(this.base, req);
  }

  updateAgent(id: string, req: UpdateAgentRequest): Observable<AgentDto> {
    return this.http.put<AgentDto>(`${this.base}/${id}`, req);
  }

  toggleStatus(id: string): Observable<AgentDto> {
    return this.http.patch<AgentDto>(`${this.base}/${id}/status`, {});
  }

  deleteAgent(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }

  listAvailableTools(): Observable<AgentToolOption[]> {
    return this.http.get<AgentToolOption[]>(`${this.base}/tools`);
  }

  // ── API Keys ──────────────────────────────────────────────────────────────

  listKeys(agentId: string): Observable<AgentApiKeyDto[]> {
    return this.http.get<AgentApiKeyDto[]>(`${this.base}/${agentId}/keys`);
  }

  createKey(agentId: string, req: CreateAgentKeyRequest): Observable<GeneratedAgentKeyResponse> {
    return this.http.post<GeneratedAgentKeyResponse>(`${this.base}/${agentId}/keys`, req);
  }

  rotateKey(agentId: string, keyId: string): Observable<GeneratedAgentKeyResponse> {
    return this.http.post<GeneratedAgentKeyResponse>(`${this.base}/${agentId}/keys/${keyId}/rotate`, {});
  }

  revokeKey(agentId: string, keyId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${agentId}/keys/${keyId}`);
  }

  // ── Conversation Logs ─────────────────────────────────────────────────────

  listConversations(agentId: string): Observable<AgentConversationSummary[]> {
    return this.http.get<AgentConversationSummary[]>(`${this.base}/${agentId}/conversations`);
  }

  getConversationMessages(agentId: string, conversationId: string): Observable<AiMessage[]> {
    return this.http.get<AiMessage[]>(
      `${this.base}/${agentId}/conversations/${conversationId}/messages`
    );
  }

  getWidgetScriptUrl(): string {
    return `${environment.aiUrl}/corvia-widget.js`;
  }
}
