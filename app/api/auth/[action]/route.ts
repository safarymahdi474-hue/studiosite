import {env} from '../../../../lib/server-env';
import {hashPassword,verifyPassword} from '../../../../lib/auth-core';
import {startSession,endSession} from '../../../../lib/session';
import {sameOrigin} from '../../../../lib/same-origin';

const fail=(error:string,status:number)=>Response.json({error},{status});
const attempts=new Map<string,{n:number,t:number}>();
function limited(key:string){const now=Date.now();if(attempts.size>5000)for(const [k,v] of attempts)if(now-v.t>15*60*1000)attempts.delete(k);const a=attempts.get(key);if(!a||now-a.t>15*60*1000){attempts.set(key,{n:1,t:now});return false}a.n++;return a.n>8}

export async function POST(req:Request,{params}:{params:Promise<{action:string}>}){
  try{
    if(!sameOrigin(req))return fail('درخواست نامعتبر است.',403);
    const {action}=await params;
    if(action==='logout'){await endSession();return Response.json({ok:true})}
    if(action!=='login'&&action!=='register')return fail('درخواست نامعتبر است.',404);
    const b:any=await req.json();
    const email=typeof b.email==='string'?b.email.trim().toLowerCase():'';
    const password=typeof b.password==='string'?b.password:'';
    if(!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email)||password.length>200)return fail('ایمیل یا رمز عبور معتبر نیست.',400);
    const ip=(req.headers.get('x-forwarded-for')||'').split(',')[0].trim()||'local';
    const rlKey=`${action}|${ip}|${email}`;if(limited(rlKey))return fail('تلاش‌های زیاد. چند دقیقه بعد دوباره امتحان کنید.',429);

    if(action==='login'){
      const row:any=await env.DB.prepare('SELECT u.id id,c.password_hash h FROM users u JOIN credentials c ON c.user_id=u.id WHERE lower(u.email)=?').bind(email).first();
      if(!verifyPassword(password,row?.h)||!row)return fail('ایمیل یا رمز عبور درست نیست.',401);
      attempts.delete(rlKey);await startSession(row.id);
      return Response.json({ok:true});
    }

    const name=typeof b.name==='string'?b.name.trim():'';
    if(!name||name.length>100)return fail('نام را وارد کنید.',400);
    if(password.length<8)return fail('رمز عبور باید حداقل ۸ نویسه باشد.',400);
    const first:any=await env.DB.prepare('SELECT 1 x FROM users LIMIT 1').first();
    const adminEmail=(process.env.ADMIN_EMAIL||'').trim().toLowerCase();
    if(!first&&adminEmail&&email!==adminEmail)return fail('ثبت‌نام اولیه فقط برای ایمیل مدیر مجاز است.',403);
    const id=crypto.randomUUID();
    try{
      await env.DB.batch([
        env.DB.prepare("INSERT INTO users(id,name,email,roles,status) SELECT ?,?,?,CASE WHEN NOT EXISTS(SELECT 1 FROM users) THEN 'admin,staff,artist' ELSE 'artist' END,CASE WHEN NOT EXISTS(SELECT 1 FROM users) THEN 'active' ELSE 'pending' END").bind(id,name,email),
        env.DB.prepare('INSERT INTO credentials(user_id,password_hash) VALUES(?,?)').bind(id,hashPassword(password)),
      ]);
    }catch{return fail('این ایمیل قبلاً ثبت شده است.',409)}
    await startSession(id);
    return Response.json({ok:true});
  }catch{return fail('درخواست معتبر نیست.',400)}
}
