import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useProfile } from '@/features/profile/queries';
import {
  DEFAULT_SLOT,
  planService,
  programsService,
  splitsService,
  type PlanDay,
  type Program,
  type Split,
  type SplitInput,
  type StartProgramInput,
} from '@/features/programs/api';
import type { PlanKind, PlanRef, ScheduleMode, SlotInput } from '@/features/programs/schemas';

export const splitKeys = {
  all: ['splits'] as const,
  list: () => [...splitKeys.all, 'list'] as const,
  detail: (id: string) => [...splitKeys.all, 'detail', id] as const,
};

export const programKeys = {
  all: ['programs'] as const,
  list: () => [...programKeys.all, 'list'] as const,
  active: () => [...programKeys.all, 'active'] as const,
  detail: (id: string) => [...programKeys.all, 'detail', id] as const,
};

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export const splitsQuery = () =>
  queryOptions({
    queryKey: splitKeys.list(),
    queryFn: () => splitsService.listSplits(),
  });

export const splitQuery = (id: string) =>
  queryOptions({
    queryKey: splitKeys.detail(id),
    queryFn: () => splitsService.getSplit(id),
  });

export const programsQuery = () =>
  queryOptions({
    queryKey: programKeys.list(),
    queryFn: () => programsService.listPrograms(),
  });

export const activeProgramQuery = () =>
  queryOptions({
    queryKey: programKeys.active(),
    queryFn: () => programsService.getActiveProgram(),
  });

export const programQuery = (id: string) =>
  queryOptions({
    queryKey: programKeys.detail(id),
    queryFn: () => programsService.getProgram(id),
  });

export function useSplits() {
  return useQuery(splitsQuery());
}

export function useSplit(id: string) {
  return useQuery(splitQuery(id));
}

export function usePrograms() {
  return useQuery(programsQuery());
}

/**
 * Looks up the current active program, loading the list first if needed, so a
 * confirmation is never skipped just because the list hasn't loaded yet.
 */
export function useFindActiveProgram() {
  const queryClient = useQueryClient();
  return async () => {
    const programs = await queryClient.ensureQueryData(programsQuery());
    return programs.find((program) => program.status === 'active') ?? null;
  };
}

export function useActiveProgram() {
  return useQuery(activeProgramQuery());
}

/** Seeds from the active program when it's the one being opened. */
export function useProgram(id: string) {
  const queryClient = useQueryClient();
  return useQuery({
    ...programQuery(id),
    initialData: () => {
      const active = queryClient.getQueryData(activeProgramQuery().queryKey);
      return active?.id === id ? active : undefined;
    },
    initialDataUpdatedAt: () => queryClient.getQueryState(programKeys.active())?.dataUpdatedAt,
  });
}

/** A program or a split, for the shared day and exercise editors. */
export function usePlan(ref: PlanRef) {
  const program = useQuery({ ...programQuery(ref.planId), enabled: ref.kind === 'program' });
  const split = useQuery({ ...splitQuery(ref.planId), enabled: ref.kind === 'split' });
  return ref.kind === 'program' ? program : split;
}

// ---------------------------------------------------------------------------
// Program mutations. Programs are small, so every change refreshes them all.
// ---------------------------------------------------------------------------

function useInvalidatePrograms() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: programKeys.all });
}

export function useStartProgram() {
  const invalidate = useInvalidatePrograms();
  return useMutation({
    mutationFn: (input: StartProgramInput) => programsService.startProgram(input),
    onSuccess: invalidate,
  });
}

/** Optionally saves a copy of the current version first. */
export function useRevertProgram(id: string) {
  const invalidate = useInvalidatePrograms();
  return useMutation({
    mutationFn: async ({ saveCopyAs }: { saveCopyAs: string | null }) => {
      if (saveCopyAs) await programsService.duplicateProgram(id, saveCopyAs);
      await programsService.revertProgram(id);
    },
    // Also refresh when only the copy succeeded.
    onSettled: invalidate,
  });
}

export function useDuplicateProgram(id: string) {
  const invalidate = useInvalidatePrograms();
  return useMutation({
    mutationFn: (name: string) => programsService.duplicateProgram(id, name),
    onSuccess: invalidate,
  });
}

export function useActivateProgram() {
  const invalidate = useInvalidatePrograms();
  return useMutation({
    mutationFn: ({ id, startDate }: { id: string; startDate: string }) =>
      programsService.activateProgram(id, startDate),
    onSuccess: invalidate,
  });
}

export function useUpdateProgramDetails(id: string) {
  const invalidate = useInvalidatePrograms();
  return useMutation({
    mutationFn: (input: { name: string; notes: string }) =>
      programsService.updateDetails(id, input),
    onSuccess: invalidate,
  });
}

export function useSetTotalWeeks(id: string) {
  const invalidate = useInvalidatePrograms();
  return useMutation({
    mutationFn: (totalWeeks: number) => programsService.setTotalWeeks(id, totalWeeks),
    onSuccess: invalidate,
  });
}

/** Saves the day order (if it changed) and then the mode + weekdays. */
export function useSetProgramSchedule(program: Pick<Program, 'id' | 'days'>) {
  const invalidate = useInvalidatePrograms();
  return useMutation({
    mutationFn: async ({
      scheduleMode,
      days,
    }: {
      scheduleMode: ScheduleMode;
      days: { id: string; weekday: number | null }[];
    }) => {
      const order = days.map((day) => day.id);
      const current = program.days.map((day) => day.id);
      if (order.some((dayId, i) => dayId !== current[i])) {
        await planService.reorderDays('program', program.id, order);
      }
      await programsService.setSchedule(
        program.id,
        scheduleMode,
        days.map((day) => day.weekday)
      );
    },
    onSettled: invalidate,
  });
}

export function useDeleteProgram() {
  const invalidate = useInvalidatePrograms();
  return useMutation({
    mutationFn: (id: string) => programsService.deleteProgram(id),
    onSuccess: invalidate,
  });
}

// ---------------------------------------------------------------------------
// Split mutations
// ---------------------------------------------------------------------------

function useInvalidateSplits() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: splitKeys.all });
}

export function useCreateSplit() {
  const invalidate = useInvalidateSplits();
  return useMutation({
    mutationFn: (input: SplitInput) => splitsService.createSplit(input),
    onSuccess: invalidate,
  });
}

export function useUpdateSplit(id: string) {
  const invalidate = useInvalidateSplits();
  return useMutation({
    mutationFn: (input: SplitInput) => splitsService.updateSplit(id, input),
    onSuccess: invalidate,
  });
}

export function useDeleteSplit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => splitsService.deleteSplit(id),
    // Programs started from it lose their template link (no more revert).
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: splitKeys.all }),
        queryClient.invalidateQueries({ queryKey: programKeys.all }),
      ]),
  });
}

export function useAddSplitDay(split: Pick<Split, 'id' | 'days'>) {
  const invalidate = useInvalidateSplits();
  return useMutation({
    mutationFn: () => {
      const position = Math.max(-1, ...split.days.map((day) => day.position)) + 1;
      return splitsService.addDay(split.id, position, `Day ${split.days.length + 1}`);
    },
    onSuccess: invalidate,
  });
}

export function useRemoveSplitDay() {
  const invalidate = useInvalidateSplits();
  return useMutation({
    mutationFn: (dayId: string) => splitsService.removeDay(dayId),
    onSuccess: invalidate,
  });
}

export function useSetDefaultWeekday() {
  const invalidate = useInvalidateSplits();
  return useMutation({
    mutationFn: ({ dayId, weekday }: { dayId: string; weekday: number | null }) =>
      splitsService.setDefaultWeekday(dayId, weekday),
    onSuccess: invalidate,
  });
}

// ---------------------------------------------------------------------------
// Day + exercise mutations, shared by programs and splits
// ---------------------------------------------------------------------------

function planDetailKey(ref: PlanRef) {
  return ref.kind === 'program' ? programKeys.detail(ref.planId) : splitKeys.detail(ref.planId);
}

function planRootKey(kind: PlanKind) {
  return kind === 'program' ? programKeys.all : splitKeys.all;
}

function useInvalidatePlan(kind: PlanKind) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: planRootKey(kind) });
}

export function useRenameDay(ref: PlanRef) {
  const invalidate = useInvalidatePlan(ref.kind);
  return useMutation({
    mutationFn: ({ dayId, name }: { dayId: string; name: string }) =>
      planService.renameDay(ref.kind, dayId, name),
    onSuccess: invalidate,
  });
}

export function useReorderDays(ref: PlanRef) {
  return useOptimisticReorder(
    ref,
    (ids) => planService.reorderDays(ref.kind, ref.planId, ids),
    (days, ids) => reorderBy(days, ids)
  );
}

/** New exercises start at 3 × 8–12 with the user's default rest time (Settings). */
export function useAddPlanExercise(ref: PlanRef) {
  const invalidate = useInvalidatePlan(ref.kind);
  const { default_rest_seconds: restSeconds } = useProfile();
  return useMutation({
    mutationFn: ({ day, exerciseId }: { day: PlanDay; exerciseId: string }) => {
      const position = Math.max(-1, ...day.exercises.map((slot) => slot.position)) + 1;
      return planService.addExercise(ref.kind, day.id, exerciseId, position, {
        ...DEFAULT_SLOT,
        restSeconds,
      });
    },
    onSuccess: invalidate,
  });
}

export function useUpdatePlanExercise(ref: PlanRef) {
  const invalidate = useInvalidatePlan(ref.kind);
  return useMutation({
    mutationFn: ({ slotId, slot }: { slotId: string; slot: SlotInput }) =>
      planService.updateExercise(ref.kind, slotId, slot),
    onSuccess: invalidate,
  });
}

export function useSwapPlanExercise(ref: PlanRef) {
  const invalidate = useInvalidatePlan(ref.kind);
  return useMutation({
    mutationFn: ({ slotId, exerciseId }: { slotId: string; exerciseId: string }) =>
      planService.swapExercise(ref.kind, slotId, exerciseId),
    onSuccess: invalidate,
  });
}

export function useRemovePlanExercise(ref: PlanRef) {
  const invalidate = useInvalidatePlan(ref.kind);
  return useMutation({
    mutationFn: (slotId: string) => planService.removeExercise(ref.kind, slotId),
    onSuccess: invalidate,
  });
}

export function useReorderPlanExercises(ref: PlanRef, dayId: string) {
  return useOptimisticReorder(
    ref,
    (ids) => planService.reorderExercises(ref.kind, dayId, ids),
    (days, ids) =>
      days.map((day) =>
        day.id === dayId ? { ...day, exercises: reorderBy(day.exercises, ids) } : day
      )
  );
}

/** Items in the order of `ids`, with positions renumbered from 0. */
function reorderBy<T extends { id: string; position: number }>(items: T[], ids: string[]): T[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  return ids.flatMap((id, position) => {
    const item = byId.get(id);
    return item ? [{ ...item, position }] : [];
  });
}

function withDays<T extends { days: PlanDay[] }>(plan: T, days: PlanDay[]): T {
  return { ...plan, days };
}

/**
 * The up/down buttons should feel instant, so the new order shows right away
 * and is rolled back if saving fails.
 */
function useOptimisticReorder(
  ref: PlanRef,
  save: (ids: string[]) => Promise<void>,
  apply: (days: PlanDay[], ids: string[]) => PlanDay[]
) {
  const queryClient = useQueryClient();
  const key = planDetailKey(ref);

  return useMutation({
    mutationFn: save,
    onMutate: async (ids: string[]) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Program | Split | null>(key);
      queryClient.setQueryData<Program | Split | null>(key, (plan) =>
        plan ? withDays(plan, apply(plan.days, ids)) : plan
      );
      return { previous };
    },
    onError: (_error, _ids, context) => {
      if (context) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: planRootKey(ref.kind) }),
  });
}
