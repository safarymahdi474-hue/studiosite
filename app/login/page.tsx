import {redirect} from 'next/navigation';
import {env} from '../../lib/server-env';
import {getSessionUser} from '../../lib/session';
import LoginForm from './login-form';
export const dynamic='force-dynamic';
export const metadata={title:'ورود | آتریه'};
export default async function Page(){
  if(await getSessionUser())redirect('/');
  const any:any=await env.DB.prepare('SELECT 1 x FROM users LIMIT 1').first();
  return <LoginForm firstUser={!any}/>
}
