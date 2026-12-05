import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, InjectionToken, inject, signal } from '@angular/core';
import { Observable, firstValueFrom, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { BACKEND_UNREACHABLE } from '../data/request-state';

export interface Account {
  id: string;
  email: string;
  name: string;
}

export interface Credentials {
  email: string;
  password: string;
}

export interface Registration extends Credentials {
  name: string;
}

export interface Details {
  name: string;
  email: string;
  password: string | null;
}

export const CHECK_DETAILS = 'Check the details and try again.';

export const LEAVE = new InjectionToken<() => void>('LEAVE', {
  providedIn: 'root',
  factory: () => () => location.assign('/welcome'),
});

function explain(error: unknown): string {
  if (!(error instanceof HttpErrorResponse) || error.status === 0 || error.status >= 500) {
    return BACKEND_UNREACHABLE;
  }
  const detail = (error.error as { detail?: unknown } | null)?.detail;
  return typeof detail === 'string' ? detail : CHECK_DETAILS;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly leave = inject(LEAVE);
  private readonly url = environment.apiUrl;
  private readonly current = signal<Account | null>(null);

  private checked: Promise<string | null> | null = null;

  readonly account = this.current.asReadonly();

  async load(): Promise<Account | null> {
    if (!this.current()) {
      this.checked ??= this.attempt(this.signedIn(this.http.get<Account>(`${this.url}/auth/me`)));
      if ((await this.checked) === BACKEND_UNREACHABLE) {
        this.checked = null;
      }
    }
    return this.current();
  }

  register(registration: Registration): Promise<string | null> {
    return this.enter('register', registration);
  }

  logIn(credentials: Credentials): Promise<string | null> {
    return this.enter('login', credentials);
  }

  async logOut(): Promise<string | null> {
    const problem = await this.attempt(this.http.post(`${this.url}/auth/logout`, {}));
    if (!problem) {
      this.leave();
    }
    return problem;
  }

  update(details: Details): Promise<string | null> {
    return this.attempt(this.signedIn(this.http.put<Account>(`${this.url}/account`, details)));
  }

  changePassword(current: string, next: string): Promise<string | null> {
    return this.attempt(this.http.put(`${this.url}/account/password`, { current, new: next }));
  }

  async deleteAccount(password: string): Promise<string | null> {
    const problem = await this.attempt(this.http.post(`${this.url}/account/delete`, { password }));
    if (!problem) {
      this.leave();
    }
    return problem;
  }

  private enter(path: 'register' | 'login', body: Credentials): Promise<string | null> {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return this.attempt(
      this.signedIn(this.http.post<Account>(`${this.url}/auth/${path}`, { ...body, timezone })),
    );
  }

  private signedIn(request: Observable<Account>): Observable<Account> {
    return request.pipe(tap((account) => this.current.set(account)));
  }

  private async attempt(request: Observable<unknown>): Promise<string | null> {
    try {
      await firstValueFrom(request);
      return null;
    } catch (error) {
      return explain(error);
    }
  }
}
