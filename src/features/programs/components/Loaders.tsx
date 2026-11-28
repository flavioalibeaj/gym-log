import type { ReactNode } from 'react';

import type { Program, Split } from '@/features/programs/api';
import {
  ErrorView,
  LoadingView,
  NotFoundView,
} from '@/features/programs/components/StateViews';
import { useProgram, useSplit } from '@/features/programs/queries';
import { idParamSchema } from '@/features/programs/schemas';

/** Validates the route param, loads the split, and renders loading/error/not-found states. */
export function WithSplit({
  id,
  children,
}: {
  id: unknown;
  children: (split: Split) => ReactNode;
}) {
  const parsed = idParamSchema.safeParse(id);
  if (!parsed.success) return <NotFoundView message="This split doesn't exist anymore." />;
  return <SplitLoader id={parsed.data}>{children}</SplitLoader>;
}

function SplitLoader({ id, children }: { id: string; children: (split: Split) => ReactNode }) {
  const split = useSplit(id);
  if (split.isPending) return <LoadingView label="Loading the split…" />;
  if (split.isError) {
    return <ErrorView message="Couldn't load this split." onRetry={() => void split.refetch()} />;
  }
  if (!split.data) return <NotFoundView message="This split doesn't exist anymore." />;
  return <>{children(split.data)}</>;
}

/** Validates the route param, loads the program, and renders loading/error/not-found states. */
export function WithProgram({
  id,
  children,
}: {
  id: unknown;
  children: (program: Program) => ReactNode;
}) {
  const parsed = idParamSchema.safeParse(id);
  if (!parsed.success) return <NotFoundView message="This program doesn't exist anymore." />;
  return <ProgramLoader id={parsed.data}>{children}</ProgramLoader>;
}

function ProgramLoader({
  id,
  children,
}: {
  id: string;
  children: (program: Program) => ReactNode;
}) {
  const program = useProgram(id);
  if (program.isPending) return <LoadingView label="Loading the program…" />;
  if (program.isError) {
    return <ErrorView message="Couldn't load this program." onRetry={() => void program.refetch()} />;
  }
  if (!program.data) return <NotFoundView message="This program doesn't exist anymore." />;
  return <>{children(program.data)}</>;
}
