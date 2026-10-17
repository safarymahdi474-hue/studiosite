import {redirect} from 'next/navigation';
import {getSessionUser} from '../../lib/session';
import Workspace from '../workspace';
export default async function Page({params}:{params:Promise<{section:string}>}){if(!(await getSessionUser()))redirect('/login');const {section}=await params;return <Workspace section={section}/>}
