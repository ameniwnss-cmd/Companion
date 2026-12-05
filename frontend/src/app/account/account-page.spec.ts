import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../environments/environment';
import { AuthService, LEAVE } from '../auth/auth.service';
import { AccountPage } from './account-page';

const API = environment.apiUrl;
const ADA = { id: 'u1', email: 'ada@example.com', name: 'Ada' };

describe('AccountPage', () => {
  const leave = vi.fn();
  let fixture: ComponentFixture<AccountPage>;
  let http: HttpTestingController;
  let page: HTMLElement;

  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  async function type(selector: string, value: string): Promise<void> {
    const input = page.querySelector(selector) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  }

  async function submit(form: string): Promise<void> {
    (page.querySelector(`[aria-label="${form}"] button[type="submit"]`) as HTMLElement).click();
    await new Promise((resolve) => setTimeout(resolve));
  }

  beforeEach(async () => {
    leave.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: LEAVE, useValue: leave },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const loading = TestBed.inject(AuthService).load();
    http.expectOne(`${API}/auth/me`).flush(ADA);
    await loading;
    fixture = TestBed.createComponent(AccountPage);
    page = fixture.nativeElement as HTMLElement;
    await settle();
    http.expectOne(`${API}/account/quiet-hours`).flush({ start: null, end: null });
    await settle();
  });

  afterEach(() => http.verify());

  it('saves a new name without asking for the password', async () => {
    expect(page.querySelector('#account-email-password')).toBeNull();
    await type('#account-name', 'Countess');
    await submit('Details');
    const request = http.expectOne({ method: 'PUT', url: `${API}/account` });
    expect(request.request.body).toEqual({
      name: 'Countess',
      email: ADA.email,
      password: null,
    });
    request.flush({ ...ADA, name: 'Countess' });
    await settle();

    expect(page.textContent).toContain('Saved.');
  });

  it('wants the password before changing the email', async () => {
    await type('#account-email', 'countess@example.com');
    await submit('Details');
    await settle();

    expect(page.textContent).toContain('Enter your password.');
  });

  it('changes the password', async () => {
    await type('#current-password', 'orbit-lamp-42');
    await type('#new-password', 'fresh-pass-9');
    await submit('Password');
    const request = http.expectOne(`${API}/account/password`);
    expect(request.request.body).toEqual({ current: 'orbit-lamp-42', new: 'fresh-pass-9' });
    request.flush(null);
    await settle();

    expect(page.textContent).toContain('Password changed.');
  });

  it('saves quiet hours only when both ends are given and differ', async () => {
    await type('#quiet-start', '22:00');
    await submit('Quiet hours');
    await settle();
    expect(page.textContent).toContain('Set both times, or neither.');

    await type('#quiet-end', '22:00');
    await submit('Quiet hours');
    await settle();
    expect(page.textContent).toContain('The two times must differ.');

    await type('#quiet-end', '07:00');
    await submit('Quiet hours');
    const request = http.expectOne({ method: 'PUT', url: `${API}/account/quiet-hours` });
    expect(request.request.body).toEqual({ start: '22:00', end: '07:00' });
    request.flush(request.request.body);
    await settle();

    expect(page.textContent).toContain('Quiet hours saved.');
  });

  it('deletes the account only after a password and a confirmation', async () => {
    await submit('Delete account');
    await settle();
    expect(page.querySelector('dialog')).toBeNull();

    await type('#delete-password', 'orbit-lamp-42');
    await submit('Delete account');
    await settle();
    (page.querySelector('[data-action="confirm"]') as HTMLButtonElement).click();
    http.expectOne(`${API}/account/delete`).flush(null);
    await settle();

    expect(leave).toHaveBeenCalledOnce();
  });
});
