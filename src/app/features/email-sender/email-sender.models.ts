// ─── Templates ───────────────────────────────────────────────────────────────

export interface EmailTemplate {
  id: string;
  name: string;
  category?: string;
  subject: string;
  bodyHtml: string;        // HTML body with {{variable}} placeholders
  variables: string[];     // e.g. ['name', 'email', 'company']
  createdAt: string;
  updatedAt: string;
  attachmentIds: string[];
}

export interface CreateTemplateRequest {
  name: string;
  category?: string;
  subject: string;
  bodyHtml: string;
  variables: string[];
  attachmentIds: string[];
}

export interface AttachmentRef {
    id: string;
    fileName: string;
    contentType: string;
    sizeBytes: number;
    storageProvider: StorageProvider;
    storageKey: string;
    checksum: string;
    inline: string;
    createdAt: string;
    version: string;
}

export type StorageProvider =
  | 'LOCAL'
  | 'POSTGRES'
  | 'S3'
  | 'GCS'
  | 'FIREBASE'
  | 'MINIO';

// ─── Campaigns ───────────────────────────────────────────────────────────────

export type CampaignStatus =
  | 'DRAFT'
  | 'PROCESSING'
  | 'SENDING'
  | 'COMPLETED'
  | 'FAILED';

export interface Campaign {
  id: string;
  name: string;
  templateId: string;
  templateName: string;
  status: CampaignStatus;
  totalEmails: number;
  freshEmails: number;      // new — not in ES yet
  existingEmails: number;   // already in ES (skipped / throttled)
  sentEmails: number;
  failedEmails: number;
  createdAt: string;
  updatedAt: string;
}

// ─── Upload result — returned after CSV or PDF extract + sync ─────────────────

export interface UploadResult {
  campaignId: string;
  totalParsed: number;
  freshEmails: number;
  sentEmails?: number;
  status?: CampaignStatus;
  existingEmails: number;
  skippedEmails: string[];
  failedToIndex: string[];
  contacts: EmailContact[];
}

export interface EmailContact {
  name: string;
  email: string;
  company: string;
  isNew: boolean;           // true = fresh, false = already in ES
  status: string;

}

// ─── Eligible emails / send status ───────────────────────────────────────────

export interface EmailDocument {
  id?: string;
  emailTo?: string;
  name?: string;
  company?: string;
  emailSentTimes?: number;
  lastSentAt?: string;
  status?: 'PENDING' | 'SENT' | 'FAILED' | 'SKIPPED';
  templateId?: string;
  delivery?: {
    status?: string;
    sentCount?: number;
    lastSentAt?: number;
    opened?: boolean;
    openCount?: number;
    firstOpenedAt?: number;
    lastOpenedAt?: number;
    clicked?: boolean;
    clickCount?: number;
    firstClickedAt?: number;
    lastClickedAt?: number;
    lastClickedUrl?: string;
  };
  recipient?: {
    email?: string;
    name?: string;
    company?: string;
  };
}

export interface EligibleCountResponse {
  count: number;
}

export interface SendResult {
  message: string;
  dispatched: number;
}

// ─── PDF extract ──────────────────────────────────────────────────────────────

export interface ExtractedEmailsResult {
  emails: string[];          // raw emails extracted
  csvContent?: string;       // after /emails-to-csv conversion
  contacts?: EmailContact[]; // parsed from csv
}

// ─── Stats ────────────────────────────────────────────────────────────────────

export interface EmailStats {
  totalSent?: number;
  sentToday?: number;
  openRate?: number;
  clickRate?: number;
  activeCampaigns?: number;
  totalCampaigns: number;
  totalEmailsSent: number;
  eligibleToSend: number;
  templatesCount: number;
}

export interface IndividualContactInput {
  email: string;
  name?: string;
  company?: string;
}

export interface IndividualContactsRequest {
  campaignId?: string;
  campaignName?: string;
  templateId?: string;
  contacts: IndividualContactInput[];
}

export interface EmailRestrictionRule {
  blockedDomains: string[];
  blockedEmails: string[];
  resendCooldownHours?: number;
}

export interface CampaignProgress {
  campaignId: string;
  totalEmails: number;
  sentEmails: number;
  failedEmails: number;
  skippedEmails: number;
  readyEmails: number;
  status: string;
  isFinished: boolean;
}

export interface ResendHistoricalRequest {
  templateId: string;
  campaignName?: string;
  campaignId?: string;
  campaignMode?: 'NEW' | 'EXISTING';
  ignoreCooldown?: boolean;
  sendImmediately?: boolean;
  cooldownHours?: number;
  selectedEmails?: string[];
}

export interface SingleEmailRequest {
  email: string;
  name?: string;
  company?: string;
  mode?: 'TEMPLATE' | 'CUSTOM';
  templateId?: string;
  customSubject?: string;
  customBodyHtml?: string;
  campaignId?: string;
  sendImmediately?: boolean;
  scheduledAt?: number;
}
