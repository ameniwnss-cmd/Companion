import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../environments/environment';
import { WelcomePage } from './welcome-page';

const API = environment.apiUrl;

describe('WelcomePage', () => {
  let fixture: ComponentFixture<WelcomePage>;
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

  async function click(selector: string): Promise<void> {
    (page.querySelector(selector) as HTMLButtonElement).click();
    await new Promise((resolve) => setTimeout(resolve));
  }

  const alerts = () =>
    Array.from(page.querySelectorAll('[role="alert"]')).map((a) => a.textContent?.trim());

  async function newcomer(): Promise<void> {
    (page.querySelectorAll('[role="group"] button')[1] as HTMLButtonElement).click();
    await settle();
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(WelcomePage);
    page = fixture.nativeElement as HTMLElement;
    await settle();
  });

  afterEach(() => http.verify());

  it('validates the sign-in form before sending anything', async () => {
    await type('#sign-in-email', 'nope');
    await click('button[type="submit"]');
    await settle();

    expect(alerts()).toEqual(["That doesn't look like an email.", 'Enter your password.']);
  });

  it('signs in and goes where the visitor was heading', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture.componentRef.setInput('returnUrl', '/diary');
    await type('#sign-in-email', 'ada@example.com');
    await type('#sign-in-password', 'orbit-lamp-42');
    await click('button[type="submit"]');
    http.expectOne(`${API}/auth/login`).flush({ id: 'u1', email: 'ada@example.com', name: 'Ada' });
    await settle();

    expect(navigate).toHaveBeenCalledWith('/diary');
  });

  it('checks the password rules and that both passwords match', async () => {
    await newcomer();
    await type('#sign-up-password', 'short');
    await type('#sign-up-confirm', 'other');
    const met = () =>
      Array.from(page.querySelectorAll('[data-met]')).map((r) => r.getAttribute('data-met'));
    expect(met()).toEqual(['false', 'true', 'false']);

    await click('button[type="submit"]');
    await settle();

    expect(alerts()).toEqual([
      'Tell us your name.',
      'Enter your email.',
      "That password doesn't follow the rules yet.",
      "The passwords don't match.",
    ]);
  });

  it('creates an account and shows what the server says when it cannot', async () => {
    await newcomer();
    await type('#sign-up-name', 'Ada');
    await type('#sign-up-email', 'ada@example.com');
    await type('#sign-up-password', 'orbit-lamp-42');
    await type('#sign-up-confirm', 'orbit-lamp-42');
    await click('button[type="submit"]');
    http
      .expectOne(`${API}/auth/register`)
      .flush(
        { detail: 'That email already has an account.' },
        { status: 409, statusText: 'Conflict' },
      );
    await settle();

    expect(alerts()).toEqual(['That email already has an account.']);
  });
});
