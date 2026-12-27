import { unregisterPushToken } from '@/features/notifications/push';
import { supabase } from '@/lib/supabase';

/** Signs out; stops pushes to this phone first, while the session (and its RLS access) still exists. */
export async function signOut(): Promise<void> {
  await unregisterPushToken().catch(() => undefined);
  await supabase.auth.signOut();
}
