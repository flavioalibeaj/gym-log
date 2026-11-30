import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppErrorBoundary } from '@/components/app-error-boundary';
import { EmptyView, ErrorView, LoadingView, NotFoundView } from '@/components/state-views';

const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  router: { back: () => mockBack() },
}));
jest.mock('expo-splash-screen', () => ({ hideAsync: jest.fn(() => Promise.resolve()) }));

beforeEach(() => {
  mockBack.mockReset();
});

describe('state views', () => {
  it('labels the loading state', async () => {
    await render(<LoadingView label="Loading workouts…" />);
    expect(screen.getByLabelText('Loading workouts…')).toBeOnTheScreen();
  });

  it('retries from the error state', async () => {
    const onRetry = jest.fn();
    await render(<ErrorView message="Couldn't load your workouts." onRetry={onRetry} />);

    expect(screen.getByText("Couldn't load your workouts.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('goes back from the not-found state', async () => {
    await render(<NotFoundView message="This workout doesn't exist anymore." />);
    await fireEvent.press(screen.getByRole('button', { name: 'Go back' }));
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('shows an empty message with an optional action', async () => {
    const onAction = jest.fn();
    const { rerender } = await render(<EmptyView message="No exercises yet." />);
    expect(screen.getByText('No exercises yet.')).toBeOnTheScreen();
    expect(screen.queryByRole('button')).toBeNull();

    await rerender(
      <EmptyView
        message="No exercises match “Zercher”."
        actionLabel="Create “Zercher”"
        actionAccessibilityLabel="Create Zercher"
        onAction={onAction}
      />
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Create Zercher' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

describe('AppErrorBoundary', () => {
  it('shows a friendly message and retries', async () => {
    const retry = jest.fn(() => Promise.resolve());
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}>
        <AppErrorBoundary error={new Error('boom')} retry={retry} />
      </SafeAreaProvider>
    );

    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeOnTheScreen();
    expect(screen.getByText(/Your logged workouts are safe/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
