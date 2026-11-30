import { render, screen } from '@testing-library/react-native';

import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { RestTimerBar } from '@/features/workout/components/RestTimerBar';

function classNameOf(element: { props: Record<string, unknown> }) {
  return String(element.props.className ?? '');
}

describe('touch targets', () => {
  it('makes every button size at least 44pt tall', async () => {
    await render(
      <>
        <Button accessibilityLabel="Default">
          <Text>Default</Text>
        </Button>
        <Button size="sm" accessibilityLabel="Small">
          <Text>Small</Text>
        </Button>
        <Button size="icon" accessibilityLabel="Icon">
          <Text>+</Text>
        </Button>
      </>
    );

    expect(classNameOf(screen.getByRole('button', { name: 'Default' }))).toMatch(/\bmin-h-11\b/);
    expect(classNameOf(screen.getByRole('button', { name: 'Small' }))).toMatch(/\bmin-h-11\b/);
    expect(classNameOf(screen.getByRole('button', { name: 'Icon' }))).toMatch(/\bh-11 w-11\b/);
  });

  it('makes inputs 44pt tall', async () => {
    await render(<Input accessibilityLabel="Email" />);
    expect(classNameOf(screen.getByLabelText('Email'))).toMatch(/\bh-11\b/);
  });
});

describe('Chip', () => {
  it('announces the selected state of a toggle chip', async () => {
    await render(<Chip label="Chest" selected={false} />);
    expect(screen.getByRole('button', { name: 'Chest', selected: false })).toBeOnTheScreen();
  });

  it("doesn't announce a selected state for an action chip", async () => {
    await render(<Chip label="+2" accessibilityLabel="Add 2 weeks" />);
    const chip = screen.getByRole('button', { name: 'Add 2 weeks' });
    expect(chip.props.accessibilityState).toEqual({ disabled: false });
  });
});

describe('RestTimerBar', () => {
  const rest = (endsInMs: number) => ({
    endsAt: new Date(Date.now() + endsInMs).toISOString(),
    totalSeconds: 90,
    notificationId: null,
    setId: null,
  });

  it("doesn't announce every tick of the countdown", async () => {
    await render(<RestTimerBar rest={rest(60_000)} onAdjust={jest.fn()} onSkip={jest.fn()} />);
    const timer = screen.getByRole('timer');
    expect(timer.props.accessibilityLiveRegion).toBe('none');
  });

  it('announces once when the rest is over', async () => {
    await render(<RestTimerBar rest={rest(-1_000)} onAdjust={jest.fn()} onSkip={jest.fn()} />);
    const timer = screen.getByRole('timer', { name: 'Rest is over' });
    expect(timer.props.accessibilityLiveRegion).toBe('polite');
  });
});
