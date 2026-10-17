import {redirect} from 'next/navigation';
import {getSessionUser} from '../lib/session';
import Workspace from './workspace';
export default async function Page(){if(!(await getSessionUser()))redirect('/login');return <Workspace section="dashboard"/>}
