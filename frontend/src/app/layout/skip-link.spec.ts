import { TestBed } from '@angular/core/testing';
import { SkipLink } from './skip-link';

describe('SkipLink', () => {
  it('moves keyboard focus to the main content', async () => {
    const main = document.body.appendChild(document.createElement('main'));
    const fixture = TestBed.createComponent(SkipLink);
    await fixture.whenStable();

    (fixture.nativeElement as HTMLElement).querySelector('button')?.click();

    expect(document.activeElement).toBe(main);
    main.remove();
  });
});
