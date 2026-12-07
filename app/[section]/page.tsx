import {notFound,redirect} from 'next/navigation';
import {getSessionUser} from '../../lib/session';
import {SECTIONS} from '../../lib/sections';
import Workspace from '../workspace';
export default async function Page({params}:{params:Promise<{section:string}>}){if(!(await getSessionUser()))redirect('/login');const {section}=await params;if(!SECTIONS.includes(section))notFound();return <Workspace section={section}/>}
