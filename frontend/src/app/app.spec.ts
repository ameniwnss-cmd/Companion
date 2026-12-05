import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../environments/environment';
import { App } from './app';
import { routes } from './app.routes';
import { AuthService } from './auth/auth.service';
import { COMPANION_URL } from './session/companion-session';

const ADA = { id: 'u1', email: 'ada@example.com', name: 'Ada' };

describe('App', () => {
  function configure(companionUrl = ''): void {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: COMPANION_URL, useValue: companionUrl },
      ],
    });
  }

  const answerMe = async (status: number) => {
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.inject(HttpTestingController)
      .expectOne(`${environment.apiUrl}/auth/me`)
      .flush(status === 200 ? ADA : null, { status, statusText: String(status) });
  };

  it('has a navigation bar once someone is signed in', async () => {
    configure('ws://companion');
    const fixture = TestBed.createComponent(App);
    const loading = TestBed.inject(AuthService).load();
    await answerMe(200);
    await loading;
    fixture.detectChanges();
    TestBed.tick();
    const http = TestBed.inject(HttpTestingController);
    for (const list of ['tasks', 'reminders', 'weekly-plans']) {
      http.expectOne(`${environment.apiUrl}/${list}`).flush([]);
    }
    http
      .expectOne(`${environment.apiUrl}/sparks`)
      .flush({ balance: 2, earned_today: 2, daily_cap: 10 });
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('2 Sparks');

    const links = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('nav a')).map(
      (a) => a.textContent?.trim(),
    );
    expect(links.slice(0, 5)).toEqual(['My room', 'Quest log', 'Diary', 'Play', 'Account']);
  });

  it('sends a visitor to the welcome page, remembering where they were going', async () => {
    configure('ws://companion');
    const arriving = RouterTestingHarness.create('/quests');
    await answerMe(401);
    await arriving;

    expect(TestBed.inject(Router).url).toBe('/welcome?returnUrl=%2Fquests');
  });

  it('explains when no companion server is configured', async () => {
    configure();
    const arriving = RouterTestingHarness.create('/does-not-exist');
    const harness = await arriving;

    expect(harness.routeNativeElement?.textContent).toContain('no companion server configured');
  });
});
