import {env} from '../../../lib/server-env';
import {APP_VERSION} from '../../../lib/version';
export const dynamic='force-dynamic';
export async function GET(){try{await env.DB.prepare('SELECT 1').first();return Response.json({ok:true,version:APP_VERSION})}catch{return Response.json({ok:false},{status:500})}}
