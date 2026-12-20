/** Owner-only staff management (Supabase mode). The RPCs check the caller's role on the server. */
import { supabase } from '@/services/supabase';
import type { StaffRole } from './types';

export interface StaffMember {
  userId: string;
  email: string;
  role: Exclude<StaffRole, null>;
  barberId: number | null;
}

const sb = () => {
  if (!supabase) throw new Error('Staff accounts need Supabase');
  return supabase;
};

export async function listStaff(): Promise<StaffMember[]> {
  const { data, error } = await sb().rpc('list_staff');
  if (error) throw new Error(error.message);
  return (data as Array<{ user_id: string; email: string; role: 'owner' | 'barber'; barber_id: number | null }>).map((r) => ({
    userId: r.user_id, email: r.email, role: r.role, barberId: r.barber_id,
  }));
}

/** The person must have signed in once (so an auth account exists). Throws 'no_such_user' otherwise. */
export async function addStaff(email: string, role: 'owner' | 'barber', barberId: number | null): Promise<void> {
  const { error } = await sb().rpc('add_staff', { p_email: email.trim(), p_role: role, p_barber_id: barberId });
  if (error) throw new Error(error.message);
}

export async function removeStaff(userId: string): Promise<void> {
  const { error } = await sb().rpc('remove_staff', { p_user_id: userId });
  if (error) throw new Error(error.message);
}
