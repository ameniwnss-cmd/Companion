import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HoldToTalk } from './hold-to-talk';

@Component({
  imports: [HoldToTalk],
  template: `
    <button
      appHoldToTalk
      holdKey="KeyT"
      (holdStart)="log.push('start')"
      (holdEnd)="log.push('end')"
    >
      Talk
    </button>
    <input />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly log: string[] = [];
}

describe('HoldToTalk', () => {
  function setup() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    return { element, log: fixture.componentInstance.log };
  }

  const key = (type: string, init: KeyboardEventInit, target: EventTarget = window) =>
    target.dispatchEvent(new KeyboardEvent(type, { bubbles: true, ...init }));

  it('starts and ends with the pointer', () => {
    const { element, log } = setup();
    const button = element.querySelector('button') as HTMLButtonElement;

    button.dispatchEvent(new Event('pointerdown'));
    button.dispatchEvent(new Event('pointerup'));

    expect(log).toEqual(['start', 'end']);
  });

  it('follows the chosen key and ignores repeats and other keys', () => {
    const { log } = setup();

    key('keydown', { code: 'Space' });
    key('keydown', { code: 'KeyT' });
    key('keydown', { code: 'KeyT', repeat: true });
    key('keyup', { code: 'KeyT' });

    expect(log).toEqual(['start', 'end']);
  });

  it('ignores the key while the user is typing', () => {
    const { element, log } = setup();

    key('keydown', { code: 'KeyT' }, element.querySelector('input') as HTMLInputElement);

    expect(log).toEqual([]);
  });
});
