import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../environments/environment';
import { MemoryDetailPage } from './memory-detail-page';
import { memory } from './memories.service.spec';

const URL = `${environment.apiUrl}/memories/m1`;

describe('MemoryDetailPage', () => {
  let fixture: ComponentFixture<MemoryDetailPage>;
  let http: HttpTestingController;
  let page: HTMLElement;

  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MemoryDetailPage);
    fixture.componentRef.setInput('id', 'm1');
    page = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('shows the memory and the words it came from', async () => {
    http.expectOne(URL).flush(memory({ source_quote: 'run a 5k by March' }));
    await settle();

    expect(page.textContent).toContain('Run a 5k by March');
    expect(page.textContent).toContain('You said: “run a 5k by March”');
  });

  it('says so when the words were not kept', async () => {
    http.expectOne(URL).flush(memory());
    await settle();

    expect(page.textContent).toContain("weren't kept");
  });

  it('explains a memory that does not exist', async () => {
    http.expectOne(URL).flush('gone', { status: 404, statusText: 'Not Found' });
    await settle();

    expect(page.querySelector('[role="alert"]')?.textContent).toContain("isn't in your diary");
  });

  it('goes back to the diary after forgetting', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    http.expectOne(URL).flush(memory());
    await settle();

    (page.querySelector('[aria-label="Forget memory"]') as HTMLButtonElement).click();
    await settle();
    (page.querySelector('[data-action="confirm"]') as HTMLButtonElement).click();
    http.expectOne({ method: 'DELETE', url: URL }).flush(null);
    await settle();

    expect(navigate).toHaveBeenCalledWith('/diary');
  });
});
