import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';

import { accountService, AccountServiceError } from '@/features/account/api';

const mockInvoke = jest.fn();

jest.mock('@/lib/supabase', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => mockInvoke(...args) } },
}));

beforeEach(() => mockInvoke.mockReset());

function httpError(status: number, body: unknown) {
  return new FunctionsHttpError(new Response(JSON.stringify(body), { status }));
}

async function deleteError(password = 'secret12') {
  try {
    await accountService.deleteAccount(password);
  } catch (error) {
    return error as AccountServiceError;
  }
  throw new Error('expected deleteAccount to fail');
}

describe('accountService.deleteAccount', () => {
  it('sends the password to the delete-account function', async () => {
    mockInvoke.mockResolvedValue({ data: { deleted: true }, error: null });
    await accountService.deleteAccount('secret12');
    expect(mockInvoke).toHaveBeenCalledWith('delete-account', { body: { password: 'secret12' } });
  });

  it('maps a wrong password', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: httpError(401, { error: 'invalid_password' }) });
    const error = await deleteError();
    expect(error).toBeInstanceOf(AccountServiceError);
    expect(error.code).toBe('wrong_password');
  });

  it('maps a network failure to the offline message', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: new FunctionsFetchError(new Error('fetch failed')) });
    const error = await deleteError();
    expect(error.code).toBe('network_error');
    expect(error.message).toBe("You're offline. Check your connection and try again.");
  });

  it('maps anything else to a friendly message', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: httpError(500, { error: 'delete_failed' }) });
    const error = await deleteError();
    expect(error.code).toBe('unexpected');
    expect(error.message).toBe("Your account couldn't be deleted. Try again.");
  });
});
