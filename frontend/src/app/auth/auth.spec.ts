import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { BACKEND_UNREACHABLE } from '../data/request-state';
import { authInterceptor } from './auth.interceptor';
import { AuthService, CHECK_DETAILS, LEAVE } from './auth.service';

const API = environment.apiUrl;
const ADA = { id: 'u1', email: 'ada@example.com', name: 'Ada' };
const CREDENTIALS = { email: ADA.email, password: 'orbit-lamp-42' };

describe('signing in', () => {
  const leave = vi.fn();
  let auth: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    leave.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: LEAVE, useValue: leave },
      ],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('keeps the account and sends the cookie with every request', async () => {
    const done = auth.logIn(CREDENTIALS);
    const request = http.expectOne(`${API}/auth/login`);
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.body.timezone).toBeTruthy();
    request.flush(ADA);

    expect(await done).toBeNull();
    expect(auth.account()).toEqual(ADA);
  });

  it.each([
    [403, { detail: 'Wrong email or password.' }, 'Wrong email or password.'],
    [422, { detail: [{ msg: 'bad' }] }, CHECK_DETAILS],
    [500, null, BACKEND_UNREACHABLE],
  ])('explains a %i answer', async (status, body, message) => {
    const done = auth.logIn(CREDENTIALS);
    http.expectOne(`${API}/auth/login`).flush(body, { status, statusText: 'no' });

    expect(await done).toBe(message);
    expect(auth.account()).toBeNull();
  });

  it('leaves when a session has expired, but not for the sign-in check', async () => {
    const client = TestBed.inject(HttpClient);
    const check = auth.load();
    http.expectOne(`${API}/auth/me`).flush(null, { status: 401, statusText: 'no' });
    await check;
    expect(leave).not.toHaveBeenCalled();

    client.get(`${API}/tasks`).subscribe({ error: () => undefined });
    http.expectOne(`${API}/tasks`).flush(null, { status: 401, statusText: 'no' });

    expect(leave).toHaveBeenCalledOnce();
  });

  it('leaves after logging out and after deleting the account', async () => {
    const out = auth.logOut();
    http.expectOne(`${API}/auth/logout`).flush(null);
    await out;

    const gone = auth.deleteAccount('orbit-lamp-42');
    http.expectOne(`${API}/account/delete`).flush(null);
    await gone;

    expect(leave).toHaveBeenCalledTimes(2);
  });
});
