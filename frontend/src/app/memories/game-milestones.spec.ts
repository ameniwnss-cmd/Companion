import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../environments/environment';
import { GameMilestones } from './game-milestones';
import { Milestone } from './milestone-card';

const CLEARED: Milestone = {
  kind: 'cleared',
  level: 1,
  at: '2026-01-01T10:00:00Z',
  best_time_ms: 41_300,
  best_stars: 2,
  golden: false,
};

describe('GameMilestones', () => {
  async function show(found: Milestone[]): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(GameMilestones);
    TestBed.tick();
    TestBed.inject(HttpTestingController)
      .expectOne(`${environment.apiUrl}/play/milestones`)
      .flush(found);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('describes each milestone by the name of its level', async () => {
    const page = await show([
      CLEARED,
      { ...CLEARED, kind: 'unlocked', level: 2, best_time_ms: null, best_stars: 0 },
    ]);

    const cards = Array.from(page.querySelectorAll('app-milestone-card'), (c) => c.textContent);
    expect(cards[0]).toContain('Cleared Mossy Path');
    expect(cards[0]).toContain('2 of 3 stars');
    expect(cards[0]).toContain('0:41.3');
    expect(cards[1]).toContain('Unlocked Firefly Hollow');
  });

  it('points to the game when there is nothing yet', async () => {
    const page = await show([]);

    expect(page.textContent).toContain('None yet.');
    expect(page.querySelector('a')?.getAttribute('href')).toBe('/play');
  });
});
