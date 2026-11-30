import { ProgramsServiceError } from '@/features/programs/api';

/** A friendly message for a failed mutation. */
export function errorMessage(error: unknown, fallback: string) {
  return error instanceof ProgramsServiceError ? error.message : fallback;
}
