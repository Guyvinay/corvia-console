import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { BioPage, BioPageResponse, CreateBioPageRequest } from '../bio-page.models';
import { environment } from '../../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class BioPageService {
    private readonly baseUrl = `${environment.linksUrl}/api/v1/bio-pages`;
  

  constructor(private http: HttpClient) {}

  getBioPages(page = 0, size = 20): Observable<BioPageResponse> {
    const params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());
    return this.http.get<BioPageResponse>(this.baseUrl, { params });
  }

  getBioPageById(id: string): Observable<BioPage> {
    return this.http.get<BioPage>(`${this.baseUrl}/${id}`);
  }

  createBioPage(req: CreateBioPageRequest): Observable<BioPage> {
    return this.http.post<BioPage>(this.baseUrl, req);
  }

  updateBioPage(id: string, req: CreateBioPageRequest): Observable<BioPage> {
    return this.http.put<BioPage>(`${this.baseUrl}/${id}`, req);
  }

  deleteBioPage(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }

  getPublicBioPage(slug: string): Observable<BioPage> {
    const publicUrl = `${environment.linksUrl}/api/v1/public/bio/${slug}`;
    return this.http.get<BioPage>(publicUrl);
  }
}
