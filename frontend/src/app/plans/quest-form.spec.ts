import { TestBed } from '@angular/core/testing';
import { QuestForm } from './quest-form';
import { QuestDraft, Task } from './quest-store';

const TASK: Task = {
  id: 't1',
  title: 'Essay',
  due_at: '2001-01-01T09:00:00Z',
  repeat_days: null,
  time_of_day: null,
  done: false,
  created_at: '2001-01-01T08:00:00Z',
};

describe('QuestForm', () => {
  async function setup(task: Task | null = null) {
    const fixture = TestBed.createComponent(QuestForm);
    fixture.componentRef.setInput('task', task);
    const saved: QuestDraft[] = [];
    fixture.componentInstance.saved.subscribe((draft) => saved.push(draft));
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;

    const type = async (selector: string, value: string) => {
      const input = page.querySelector(selector) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const click = async (element: Element | null) => {
      (element as HTMLElement).click();
      await fixture.whenStable();
    };
    const submit = () => click(page.querySelector('button[type="submit"]'));
    const alerts = () =>
      Array.from(page.querySelectorAll('[role="alert"]')).map((a) => a.textContent?.trim());

    return { page, saved, type, click, submit, alerts };
  }

  it('asks for a name before saving', async () => {
    const { type, submit, alerts, saved } = await setup();

    await type('#quest-title', '   ');
    await submit();

    expect(alerts()).toContain('Give the quest a name.');
    expect(saved).toEqual([]);
  });

  it('refuses a name that is too long and a time in the past', async () => {
    const { type, submit, alerts, saved } = await setup();

    await type('#quest-title', 'x'.repeat(201));
    await type('#quest-due', '2001-01-01T09:00');
    await submit();

    expect(alerts()).toEqual(['Keep it under 200 characters.', 'Pick a time in the future.']);
    expect(saved).toEqual([]);
  });

  it('saves a one-off quest with its due time in UTC', async () => {
    const { type, submit, saved } = await setup();

    await type('#quest-title', ' Essay ');
    await type('#quest-due', '2099-05-01T09:00');
    await submit();

    expect(saved).toEqual([
      {
        title: 'Essay',
        due_at: new Date('2099-05-01T09:00').toISOString(),
        repeat_days: null,
        time_of_day: null,
      },
    ]);
  });

  it('needs a day for a repeating quest and orders the days', async () => {
    const { page, type, click, submit, alerts, saved } = await setup();

    await type('#quest-title', 'Run');
    await click(page.querySelector('input[type="checkbox"]'));
    await submit();
    expect(alerts()).toContain('Pick at least one day.');

    await click(page.querySelector('[aria-label="friday"]'));
    await click(page.querySelector('[aria-label="monday"]'));
    await type('#quest-time', '07:30');
    await submit();

    expect(saved).toEqual([
      { title: 'Run', due_at: null, repeat_days: ['monday', 'friday'], time_of_day: '07:30' },
    ]);
  });

  it('keeps an overdue time that was not changed while editing', async () => {
    const { page, type, submit, saved } = await setup(TASK);

    expect((page.querySelector('#quest-title') as HTMLInputElement).value).toBe('Essay');
    await type('#quest-title', 'Final essay');
    await submit();

    expect(saved[0]).toMatchObject({ title: 'Final essay', due_at: TASK.due_at });
  });
});
