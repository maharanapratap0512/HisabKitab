import { Injectable } from '@angular/core';
import { HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiService } from 'src/app/services/api.service';
import { AuthService } from 'src/app/services/auth.service';

export function resolveSutramBackendOrigin(api?: ApiService): string {
  const baseUrl = api?.getUrl('BASE');
  if (baseUrl) {
    return baseUrl.replace(/\/api\/?$/, '').replace(/\/$/, '');
  }
  const currentHost = window.location.hostname || 'localhost';
  const portMatch = window.location.host.match(/:(\d+)/);
  const fPort = portMatch ? +portMatch[1] : 4200;
  const bPort = fPort - 1000;
  const protocol = window.location.protocol || 'http:';
  return `${protocol}//${currentHost}:${bPort}`;
}

@Injectable()
export class SutramOriginInterceptor implements HttpInterceptor {
  constructor(
    private api: ApiService,
    private auth: AuthService
  ) {}

  intercept(req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    const url = req.url || '';
    const isRelativeSutram = url.startsWith('/api/_sutram') || url.startsWith('/_sutram');
    const origin = resolveSutramBackendOrigin(this.api);
    const isAbsoluteSutram = origin && url.startsWith(origin) && (url.includes('/_sutram') || url.includes('/api/_sutram'));

    if (!isRelativeSutram && !isAbsoluteSutram) {
      return next.handle(req);
    }

    const nextUrl = isRelativeSutram ? `${origin}${url}` : url;
    const deptId = this.getActiveDeptId();

    const headers: Record<string, string> = {};
    if (deptId && !req.headers.has('X-HK-Dept-Id')) {
      headers['X-HK-Dept-Id'] = String(deptId);
    }

    const unmaskTokens = this.getUnmaskTokensHeader();
    if (unmaskTokens && !req.headers.has('x-unmask-tokens')) {
      headers['x-unmask-tokens'] = unmaskTokens;
    }

    return next.handle(req.clone({
      url: nextUrl,
      setHeaders: headers
    }));
  }

  private getUnmaskTokensHeader(): string {
    try {
      const raw = window.sessionStorage.getItem('sutram_project_unmask_tokens');
      if (!raw) return '';
      const map = JSON.parse(raw);
      if (!map || typeof map !== 'object') return '';
      const tokens: string[] = [];
      for (const list of Object.values(map)) {
        if (Array.isArray(list)) {
          for (const t of list) {
            if (typeof t === 'string' && t.trim() && !tokens.includes(t.trim())) {
              tokens.push(t.trim());
            }
          }
        }
      }
      return tokens.join(',');
    } catch {
      return '';
    }
  }

  private getActiveDeptId(): number | null {
    const direct = Number(this.auth?.webUser?.dept_id);
    if (direct > 0) return direct;
    try {
      const raw = window.sessionStorage.getItem('WebUser');
      if (raw) {
        const parsed = JSON.parse(raw);
        const id = Number(parsed?.dept_id);
        if (id > 0) return id;
      }
    } catch {}
    return null;
  }
}
