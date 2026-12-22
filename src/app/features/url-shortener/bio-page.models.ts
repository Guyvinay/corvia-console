export interface BioLinkItem {
  title: string;
  url: string;
}

export interface BioPage {
  id: string;
  slug: string;
  profileName: string;
  jobTitle?: string;
  company?: string;
  location?: string;
  bioText?: string;
  avatarUrl?: string;
  coverBannerUrl?: string;
  theme?: 'PURPLE' | 'DARK' | 'OCEAN' | 'MINIMAL';
  linksJson?: string;
  socialLinksJson?: string;
  skillsJson?: string;
  bioUrl: string;
  views: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBioPageRequest {
  slug?: string;
  profileName: string;
  jobTitle?: string;
  company?: string;
  location?: string;
  bioText?: string;
  avatarUrl?: string;
  coverBannerUrl?: string;
  theme?: string;
  linksJson?: string;
  socialLinksJson?: string;
  skillsJson?: string;
}

export interface BioPageResponse {
  content: BioPage[];
  totalElements: number;
  totalPages: number;
  page: number;
  size: number;
}
