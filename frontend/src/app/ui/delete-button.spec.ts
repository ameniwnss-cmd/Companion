import { TestBed } from '@angular/core/testing';
import { DeleteButton } from './delete-button';

describe('DeleteButton', () => {
  async function setup() {
    const fixture = TestBed.createComponent(DeleteButton);
    fixture.componentRef.setInput('label', 'Delete task Stretch');
    fixture.componentRef.setInput('question', 'Delete this task?');
    let confirmed = 0;
    fixture.componentInstance.confirmed.subscribe(() => confirmed++);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const click = async (selector: string) => {
      (element.querySelector(selector) as HTMLButtonElement).click();
      await fixture.whenStable();
    };
    await click('[aria-label="Delete task Stretch"]');
    return { element, click, confirmed: () => confirmed };
  }

  it('asks before deleting', async () => {
    const { element, confirmed } = await setup();

    expect(element.querySelector('dialog')?.textContent).toContain('Delete this task?');
    expect(confirmed()).toBe(0);
  });

  it('deletes once the user confirms', async () => {
    const { element, click, confirmed } = await setup();

    await click('[data-action="confirm"]');

    expect(confirmed()).toBe(1);
    expect(element.querySelector('dialog')).toBeNull();
  });

  it('keeps the item when the user cancels', async () => {
    const { element, click, confirmed } = await setup();

    await click('[data-action="cancel"]');

    expect(confirmed()).toBe(0);
    expect(element.querySelector('dialog')).toBeNull();
  });
});
