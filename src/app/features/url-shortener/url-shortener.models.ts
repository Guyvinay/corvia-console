export type LinkStatus = 'ACTIVE' | 'PAUSED' | 'EXPIRED';

export interface ShortenedUrl {
  id: string;
  shortCode: string;         // e.g. "hr-onboard"
  shortUrl: string;          // full short URL e.g. "fmx.io/hr-onboard"
  originalUrl: string;
  title: string;
  tag?: string;
  status: LinkStatus;
  totalClicks: number;
  uniqueClicks: number;
  expiresAt?: string;        // ISO date, null = never
  maxClicks?: number;        // null = unlimited
  isPasswordProtected?: boolean;
  iosUrl?: string;
  androidUrl?: string;
  geoRulesJson?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;         // user email
}

export interface CreateLinkRequest {
  originalUrl: string;
  shortCode?: string;        // optional custom slug — backend generates if omitted
  title: string;
  tag?: string;
  expiresAt?: string;
  maxClicks?: number;
  password?: string;
  iosUrl?: string;
  androidUrl?: string;
  geoRulesJson?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
}

export interface UpdateLinkRequest {
  title?: string;
  tag?: string;
  status?: LinkStatus;
  expiresAt?: string;
  maxClicks?: number;
  password?: string;
  iosUrl?: string;
  androidUrl?: string;
  geoRulesJson?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
}

export interface ClickDataPoint {
  date: string;              // ISO date "2025-03-01"
  clicks: number;
}

export interface LinkAnalytics {
  linkId: string;
  totalClicks: number;
  uniqueClicks: number;
  clicksOverTime: ClickDataPoint[];
  topReferrers: { source: string; count: number }[];
  topCountries: { country: string; count: number }[];
  deviceBreakdown: { device: string; count: number }[];
}

export interface LinkPageResponse {
  content: ShortenedUrl[];
  totalElements: number;
  totalPages: number;
  page: number;
  size: number;
}

export interface LinkStats {
  clicksToday?: number;
  topLinks?: never[];
  totalLinks: number;
  totalClicks: number;
  activeLinks: number;
  avgClicksPerLink: number;
}
