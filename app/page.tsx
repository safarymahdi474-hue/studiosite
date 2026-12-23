import { redirect } from 'next/navigation';
import { getSessionUser } from '../lib/session';

export default async function Page() {
  if (!(await getSessionUser())) redirect('/login');
  redirect('/dashboard');
}
