import { Injectable } from "@angular/core";
import { HttpClient, HttpHeaders } from "@angular/common/http";
import { Router } from "@angular/router";
import { BehaviorSubject, EMPTY, map, Observable, switchMap, tap, catchError, throwError } from "rxjs";
import { environment } from "../../../environments/environment";
import { LoginRequest, AuthResponse, AuthUser } from "../models/auth.models";
import { ChatMessage } from "../../features/chat/chat.models";

const TOKEN_KEY = "ff_access_token";
const REFRESH_KEY = "ff_refresh_token";
const USER_KEY = "ff_user";

@Injectable({ providedIn: "root" })
export class AuthService {

  private readonly base = `${environment.authUrl}/api/auth`;
  private readonly notifUrl = `${environment.emailUrl}`;
  private readonly emptyUser: AuthUser = {
    id: 0,
    email: "",
    name: "",
    role: "ADMIN",
    active: false,
    createdAt: 0,
    updatedAt: 0,
    roles: [],
    tenant: {
      tenantId: "",
      tenantName: "",
      adminEmail: "",
      adminName: "",
      adminPhone: "",
      auditLogsEnabled: false,
      maxMembers: 0,
      maxStorageMb: 0,
      plan: "",
      ssoEnabled: false,
      tenantActive: false,
      webhooksEnabled: false
    }
  };

  private _currentUser$ = new BehaviorSubject<AuthUser>(this.loadUser());
  readonly currentUser$ = this._currentUser$.asObservable();

  constructor(
    private http: HttpClient,
    private router: Router,
  ) { }

  // ── Getters ────────────────────────────────────────────────────────────────

  get currentUser(): AuthUser {
    return this._currentUser$.value;
  }

  get isSuperAdmin(): boolean {
    const u = this.currentUser;
    const isPublic = (u?.tenant?.tenantId ?? 'public').toLowerCase() === 'public';
    if (!isPublic) return false;
    if (u?.superAdmin === true || u?.roleCode === 'SUPER_ADMIN') return true;
    return u?.roles?.some(r => r.active && r.roleCode === 'SUPER_ADMIN') ?? false;
  }

  get isAdmin(): boolean {
    const u = this.currentUser;
    if (u?.admin === true || this.isSuperAdmin) return true;
    return u?.roles?.some(role => role.active && role.admin) ?? false;
  }

  get effectiveDashboardRole(): 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'USER' {
    if (this.isSuperAdmin) return 'SUPER_ADMIN';
    if (this.isAdmin) return 'TENANT_ADMIN';
    return 'USER';
  }

  get isLoggedIn(): boolean {
    return !!this.getToken();
  }
  get userInitials(): string {
    const u = this.currentUser;
    if (!u) return "";
    return u.name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  }

  // ── Email / Password Login ─────────────────────────────────────────────────
  login(payload: LoginRequest): Observable<AuthResponse> {
    const { email, password } = payload;

    const basicAuth = "Basic " + btoa(`${email}:${password}`);

    const headers = new HttpHeaders({
      Authorization: basicAuth,
    });

    return this.http
      .get<Omit<AuthResponse, "user">>(`${this.base}/login`, { headers })
      .pipe(
        tap((res) => this.persistTokens(res.accessToken, res.refreshToken)),
        switchMap((res) =>
          this.fetchCurrentUser().pipe(
            map((user) => ({
              ...res,
              user,
            })),
          ),
        ),
        tap((res) => {
          this.setUser(res.user);
          this.syncWidgetUser(res.user);
        }),
      );
  }

  // ── Refresh Token ──────────────────────────────────────────────────────────
  refreshToken(): Observable<AuthResponse> {
    const refreshToken = this.getRefreshToken();
    if (!refreshToken) {
      this.logout();
      return throwError(() => new Error('No refresh token available'));
    }

    const headers = new HttpHeaders({
      Authorization: `Bearer ${refreshToken}`
    });

    return this.http
      .get<Omit<AuthResponse, "user">>(`${this.base}/refresh`, { headers })
      .pipe(
        tap((res) => this.persistTokens(res.accessToken, res.refreshToken)),
        switchMap((res) =>
          this.fetchCurrentUser().pipe(
            map((user) => ({
              ...res,
              user,
            })),
          ),
        ),
        tap((res) => {
          this.setUser(res.user);
          this.syncWidgetUser(res.user);
        }),
        catchError((err) => {
          this.logout();
          return throwError(() => err);
        })
      );
  }

  // ── OAuth ──────────────────────────────────────────────────────────────────
  /**
   * Redirect to backend OAuth initiation endpoint.
   * Backend redirects to provider, then back to /auth/callback?code=...
   */
  initiateOAuth(provider: "google" | "github"): void {
    // const redirectUri = encodeURIComponent(`${window.location.origin}/auth/callback`);
    const redirectUri = `${window.location.origin}/auth/callback`;
    window.location.href = `${environment.authUrl}/oauth2/authorize/${provider}?redirect_uri=${redirectUri}`;
  }

  persist(res: AuthResponse): void {
    localStorage.setItem(TOKEN_KEY, res.accessToken);
    localStorage.setItem(REFRESH_KEY, res.refreshToken);
    localStorage.setItem(USER_KEY, JSON.stringify(res.user));
    this._currentUser$.next(res.user);
    this.syncWidgetUser(res.user);
  }

  /**
   * Passes the logged-in user's identity & live token getter to the embedded Corvia widget
   * (same exact integration a client portal uses — zero Corvia-specific magic).
   */
  syncWidgetUser(user: AuthUser = this.currentUser): void {
    if (!this.isLoggedIn || !user?.id) return;
    const apply = (retriesLeft: number) => {
      const widget = (window as any).CorviaWidget;
      if (widget && typeof widget.setUser === 'function') {
        widget.setUser({
          id: String(user.id),
          label: user.email || user.name || String(user.id),
          getToken: () => this.getToken(),
        });
      } else if (retriesLeft > 0) {
        setTimeout(() => apply(retriesLeft - 1), 250);
      }
    };
    apply(20);
  }

  // ── Token helpers ──────────────────────────────────────────────────────────
  getToken(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  getRefreshToken(): string | null {
    return localStorage.getItem(REFRESH_KEY);
  }

  logout(): void {
    const token = this.getToken();
    if (token) {
      this.http.post(`${this.base}/logout`, {}, {
        headers: new HttpHeaders({ Authorization: `Bearer ${token}` }),
      }).pipe(catchError(() => EMPTY)).subscribe();
    }
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_KEY);
    localStorage.removeItem(USER_KEY);
    this._currentUser$.next(this.emptyUser);
    (window as any).CorviaWidget?.clearUser?.();
    this.router.navigate(["/auth/login"]);
  }

  private loadUser(): AuthUser {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw): this.emptyUser;
    } catch {
      return this.emptyUser;
    }
  }

  persistTokens(accessToken: string, refreshToken: string): void {
    localStorage.setItem(TOKEN_KEY, accessToken);
    localStorage.setItem(REFRESH_KEY, refreshToken);
  }

  fetchCurrentUser(): Observable<AuthUser> {
    return this.http.get<AuthUser>(`${this.base}/me`);
  }

  setUser(user: AuthUser): void {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    this._currentUser$.next(user);
  }

  // ── Password Reset ─────────────────────────────────────────────────────────
  requestPasswordReset(email: string): Observable<any> {
    return this.http.get<any>(`${this.base}/request-password-reset`, {
      params: { email }
    });
  }

  validateResetPassword(email: string, token: string): Observable<any> {
    return this.http.get<any>(`${this.base}/validate-reset-password`, {
      params: { email, token }
    });
  }

  resetPassword(payload: { email: string; token: string; newPassword: string }): Observable<any> {
    return this.http.post<any>(`${this.base}/reset-password`, payload);
  }

  getPrivateChatHistory(userA: string, userB: string): Observable<any[]> {
    return this.http.get<any[]>(
      `${this.notifUrl}/api/chat/history/private`,
      {
        params: {
          userA,
          userB,
        },
      },
    );
  }


  getUserPresence(userB: string) {
    return this.http.get<any>(
      `${this.notifUrl}/api/chat/presence/${userB}`
    );
  }

  saveAndOpenConversation(
    peerEmail: string,
    peerName: string,
  ): Observable<void> {
    const me = this.currentUser;
    if (!me) return EMPTY;

    return this.http.post<void>(
      `${this.notifUrl}/api/chat/conversations`,
      null,
      {
        params: { currentUser: me.email, peerEmail },
      },
    );
  }

  getConversations(): Observable<string[]> {
    const me = this.currentUser;
    if (!me) return EMPTY;

    return this.http.get<string[]>(
      `${this.notifUrl}/api/chat/conversations`,
      {
        params: { user: me.email },
      },
    );
  }
}
