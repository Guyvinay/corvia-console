import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  EmailTemplate, CreateTemplateRequest,
  Campaign, UploadResult, EmailDocument,
  SendResult, ExtractedEmailsResult, EmailStats,
  EmailContact, IndividualContactsRequest,
  EmailRestrictionRule, CampaignProgress,
  AttachmentRef, ResendHistoricalRequest, SingleEmailRequest
} from '../email-sender.models';
import { ApiResponse, PagedResponse } from '../../../core/models/models';

@Injectable({ providedIn: 'root' })
export class EmailSenderService {
  private readonly emailBase    = `${environment.authUrl}/api/v1/emails`;
  private readonly pdfBase      = `${environment.authUrl}/api/pdf`;
  private readonly templateBase = `${environment.authUrl}/api/v1/email-templates`;
  private readonly campaignBase = `${environment.authUrl}/api/v1/campaigns`;
  private readonly storageBase = `${environment.authUrl}/api/v1/storage`;


  constructor(private http: HttpClient) {}

  // ── Stats ──────────────────────────────────────────────────────────────────

  getStats(): Observable<ApiResponse<EmailStats>> {
    return this.http.get<ApiResponse<EmailStats>>(`${this.emailBase}/stats`);
  }

  // ── Templates ─────────────────────────────────────────────────────────────

  getTemplates(): Observable<ApiResponse<PagedResponse<EmailTemplate>>> {
    return this.http.get<ApiResponse<PagedResponse<EmailTemplate>>>(this.templateBase);
  }

  getTemplate(id: string): Observable<ApiResponse<EmailTemplate>> {
    return this.http.get<ApiResponse<EmailTemplate>>(`${this.templateBase}/${id}`);
  }

  createTemplate(payload: CreateTemplateRequest): Observable<ApiResponse<EmailTemplate>> {
    return this.http.post<ApiResponse<EmailTemplate>>(this.templateBase, payload);
  }

  updateTemplate(id: string, payload: Partial<CreateTemplateRequest>): Observable<ApiResponse<EmailTemplate>> {
    return this.http.patch<ApiResponse<EmailTemplate>>(`${this.templateBase}/${id}`, payload);
  }

  deleteTemplate(id: string): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.templateBase}/${id}`);
  }

  getAllEmailLogs(
    page: number = 0,
    size: number = 20,
    search?: string,
    status?: string
  ): Observable<ApiResponse<PagedResponse<any>>> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());

    if (search) params = params.set('search', search);
    if (status) params = params.set('status', status);

    return this.http.get<ApiResponse<PagedResponse<any>>>(`${this.emailBase}/all-logs`, { params });
  }

  getRecipientHistory(email: string): Observable<ApiResponse<any[]>> {
    const params = new HttpParams().set('email', email);
    return this.http.get<ApiResponse<any[]>>(`${this.emailBase}/recipient-history`, { params });
  }

  resendHistoricalEmails(req: ResendHistoricalRequest): Observable<ApiResponse<UploadResult>> {
    return this.http.post<ApiResponse<UploadResult>>(`${this.emailBase}/resend-historical`, req);
  }

  previewHistoricalEmails(cooldownHours: number = 480, selectedEmails?: string[]): Observable<ApiResponse<EmailContact[]>> {
    let params = new HttpParams().set('cooldownHours', cooldownHours.toString());
    if (selectedEmails && selectedEmails.length > 0) {
      selectedEmails.forEach(e => {
        params = params.append('selectedEmails', e);
      });
    }
    return this.http.get<ApiResponse<EmailContact[]>>(`${this.emailBase}/resend-historical/preview`, { params });
  }

  uploadAttachment(file: File): Observable<ApiResponse<AttachmentRef>> {
    const formData = new FormData();
    formData.append('file', file);

    return this.http.post<ApiResponse<AttachmentRef>>(
      `${this.storageBase}/attachments`,
      formData
    );
  }

  getAttachmentsByTemplate(templateId: string): Observable<ApiResponse<AttachmentRef[]>> {
    return this.http.get<ApiResponse<AttachmentRef[]>>(
      `${this.storageBase}/templates/${templateId}/attachments`
    );
  }


  // ── CSV upload ─────────────────────────────────────────────────────────────

  // ── CSV upload ─────────────────────────────────────────────────────────────

  uploadCsv(
    file: File,
    templateId?: string,
    campaignName?: string,
    campaignId?: string
  ): Observable<ApiResponse<UploadResult>> {

    const form = new FormData();
    form.append('file', file);

    let params = new HttpParams();
    if (templateId) params = params.set('templateId', templateId);
    if (campaignName) params = params.set('campaignName', campaignName);
    if (campaignId) params = params.set('campaignId', campaignId);

    return this.http.post<ApiResponse<UploadResult>>(
      `${this.emailBase}/upload-csv`,
      form,
      { params }
    );
  }

  extractEmailsFromRawCsv(
    files: File[],
    templateId?: string,
    campaignName?: string,
    campaignId?: string
  ): Observable<ApiResponse<UploadResult>> {

    const form = new FormData();
    files.forEach(f => form.append('files', f));

    let params = new HttpParams();
    if (templateId) params = params.set('templateId', templateId);
    if (campaignName) params = params.set('campaignName', campaignName);
    if (campaignId) params = params.set('campaignId', campaignId);

    return this.http.post<ApiResponse<UploadResult>>(
      `${this.emailBase}/extract-emails-csv`,
      form,
      { params }
    );
  }

  // ── PDF / HTML extract ────────────────────────────────────────────────────

  extractEmailsFromPdf(
    files: File[],
    templateId?: string,
    campaignName?: string,
    campaignId?: string
  ): Observable<ApiResponse<UploadResult>> {

    const form = new FormData();
    files.forEach(f => form.append('files', f));

    let params = new HttpParams();
    if (templateId) params = params.set('templateId', templateId);
    if (campaignName) params = params.set('campaignName', campaignName);
    if (campaignId) params = params.set('campaignId', campaignId);

    return this.http.post<ApiResponse<UploadResult>>(
      `${this.emailBase}/extract-emails-pdf`,
      form,
      { params }
    );
  }

  extractEmailsFromHtml(
    files: File[],
    templateId?: string,
    campaignName?: string,
    campaignId?: string
  ): Observable<ApiResponse<UploadResult>> {

    const form = new FormData();
    files.forEach(f => form.append('files', f));

    let params = new HttpParams();
    if (templateId) params = params.set('templateId', templateId);
    if (campaignName) params = params.set('campaignName', campaignName);
    if (campaignId) params = params.set('campaignId', campaignId);

    return this.http.post<ApiResponse<UploadResult>>(
      `${this.emailBase}/extract-emails-html`,
      form,
      { params }
    );
  }

  addIndividualContacts(
    payload: IndividualContactsRequest
  ): Observable<ApiResponse<UploadResult>> {
    return this.http.post<ApiResponse<UploadResult>>(
      `${this.emailBase}/individual`,
      payload
    );
  }

  emailsToCsv(emails: string[]): Observable<string> {
    return this.http.post(`${this.pdfBase}/emails-to-csv`, emails, { responseType: 'text' });
  }

  // ── Sync raw emails + template ────────────────────────────────────────────

  syncEmails(rawInput: string): Observable<Record<string, EmailDocument>> {
    return this.http.post<Record<string, EmailDocument>>(
      `${this.emailBase}/sync`, rawInput,
      { headers: { 'Content-Type': 'text/plain' } }
    );
  }

  // ── Eligible / send ───────────────────────────────────────────────────────

  getEligibleCount(campaignId?: string): Observable<number> {
    const filter: any = {
      validEmail: true,
      resendEligible: true,
      environment: 'development',
      retryCountTo: 5,
      emailSentTimesTo: 1,
      statuses: ['READY'],
      excludeStatuses: ['DISABLED']
    };
    if(campaignId) filter['campaignId'] = campaignId;
    return this.http.post<number>(`${this.emailBase}/eligible-email-count`, filter);
  }

  getEligibleEmails(hours = 12): Observable<EmailDocument[]> {
    const p = new HttpParams().set('hours', String(hours));
    return this.http.post<EmailDocument[]>(`${this.emailBase}/eligible-emails`, null, { params: p });
  }

  scheduleCampaign(campaignId: string, scheduledAt: number): Observable<ApiResponse<string>> {
    const params = new HttpParams()
      .set('campaignId', campaignId)
      .set('scheduledAt', scheduledAt.toString());
    return this.http.post<ApiResponse<string>>(`${this.emailBase}/schedule-campaign`, {}, { params });
  }

  sendFromElastic(campaignId: string = '', ignoreCooldown: boolean = false, overrideTemplateId?: string, overrideCampaignId?: string, selectedEmails?: string[], resendFailed: boolean = false): Observable<ApiResponse<string>> {
    const filter: any = {
      validEmail: true,
      resendEligible: true,
      retryCountTo: 5,
      emailSentTimesTo: 5,
      statuses: ['READY'],
      excludeStatuses: ['DISABLED']
    };
    if (campaignId) {
      filter.campaignId = campaignId;
    }
    if (selectedEmails && selectedEmails.length > 0) {
      filter.emails = selectedEmails;
    }

    let params: any = {};
    if (ignoreCooldown) {
      params.ignoreCooldown = 'true';
    }
    if (resendFailed) {
      params.resendFailed = 'true';
    }
    if (overrideTemplateId) {
      params.overrideTemplateId = overrideTemplateId;
    }
    if (overrideCampaignId) {
      params.overrideCampaignId = overrideCampaignId;
    }

    return this.http.post<ApiResponse<string>>(`${this.emailBase}/send-from-elastic`, filter, { params });
  }

  getEmailsByIds(ids: string[]): Observable<EmailDocument[]> {
    return this.http.post<EmailDocument[]>(`${this.emailBase}/email-docs-by-ids`, ids);
  }

  // ── Campaign history ──────────────────────────────────────────────────────

  getCampaigns(): Observable<ApiResponse<PagedResponse<Campaign>>> {
    return this.http.get<ApiResponse<PagedResponse<Campaign>>>(this.campaignBase);
  }

  getCampaign(id: string): Observable<ApiResponse<Campaign>> {
    return this.http.get<ApiResponse<Campaign>>(`${this.campaignBase}/${id}`);
  }

  updateCampaign(id: string, campaign: any): Observable<ApiResponse<String>> {
    return this.http.put<ApiResponse<String>>(`${this.campaignBase}/${id}`, campaign);
  }

  getCampaignContacts(
    campaignId: string,
    page: number = 0,
    size: number = 25
  ): Observable<ApiResponse<PagedResponse<EmailContact>>> {
    let params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());

    return this.http.get<ApiResponse<PagedResponse<EmailContact>>>(
      `${this.emailBase}/campaign/${campaignId}`,
      { params }
    );
  }

  // ── Restrictions & Campaign Progress ───────────────────────────────────────

  getRestrictions(): Observable<ApiResponse<EmailRestrictionRule>> {
    return this.http.get<ApiResponse<EmailRestrictionRule>>(`${this.emailBase}/restrictions`);
  }

  updateRestrictions(payload: EmailRestrictionRule): Observable<ApiResponse<EmailRestrictionRule>> {
    return this.http.put<ApiResponse<EmailRestrictionRule>>(`${this.emailBase}/restrictions`, payload);
  }

  getCampaignProgress(campaignId: string): Observable<ApiResponse<CampaignProgress>> {
    return this.http.get<ApiResponse<CampaignProgress>>(`${this.emailBase}/campaign/${campaignId}/progress`);
  }

  // ── Deletion ───────────────────────────────────────────────────────────────

  deleteCampaign(id: string): Observable<ApiResponse<string>> {
    return this.http.delete<ApiResponse<string>>(`${this.emailBase}/campaign/${id}`);
  }

  deleteCampaigns(ids: string[]): Observable<ApiResponse<string>> {
    return this.http.post<ApiResponse<string>>(`${this.emailBase}/campaigns/batch-delete`, ids);
  }

  deleteCampaignContacts(campaignId: string, emails: string[]): Observable<ApiResponse<string>> {
    return this.http.post<ApiResponse<string>>(`${this.emailBase}/campaign/${campaignId}/delete-contacts`, emails);
  }

  sendSingleEmail(payload: SingleEmailRequest): Observable<ApiResponse<UploadResult>> {
    return this.http.post<ApiResponse<UploadResult>>(`${this.emailBase}/send-single`, payload);
  }

  getAnalyticsSummary(duration: string = '7d', campaignId?: string): Observable<ApiResponse<any>> {
    let params: any = { duration };
    if (campaignId) params.campaignId = campaignId;
    return this.http.get<ApiResponse<any>>(`${this.emailBase}/analytics/summary`, { params });
  }
}
