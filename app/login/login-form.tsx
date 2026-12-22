'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {Button} from '../../components/vuno-ui';
export default function LoginForm({firstUser}:{firstUser:boolean}){
  const router=useRouter();
  const [mode,setMode]=useState<'login'|'register'>(firstUser?'register':'login');
  const [error,setError]=useState('');const [busy,setBusy]=useState(false);
  async function submit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();if(busy)return;setBusy(true);setError('');
    const f=new FormData(e.currentTarget);
    try{
      const r=await fetch('/api/auth/'+mode,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(f))});
      const d:any=await r.json();if(!r.ok)throw Error(d.error);
      router.replace('/');
    }catch(err:any){setError(err.message||'خطا در ارتباط با سرور.');setBusy(false)}
  }
  return <main className="auth-wrap"><form className="auth-card" onSubmit={submit}>
    <div className="authlogo"><img className="logo logo-black" src="/logo-black.png" alt="VUNO Agency"/><img className="logo logo-white" src="/logo-white.png" alt="VUNO Agency"/></div>
    <p className="auth-note">{mode==='register'?(firstUser?'اولین حساب ساخته‌شده، مدیر سامانه می‌شود.':'حساب جدید پس از تأیید مدیر فعال می‌شود.'):'برای ادامه وارد شوید.'}</p>
    {error&&<div className="error">{error}</div>}
    {mode==='register'&&<label>نام<input name="name" required maxLength={100} autoComplete="name"/></label>}
    <label>ایمیل<input name="email" type="email" dir="ltr" required autoComplete="email"/></label>
    <label>رمز عبور<input name="password" type="password" dir="ltr" required minLength={mode==='register'?8:1} autoComplete={mode==='register'?'new-password':'current-password'}/></label>
    <Button variant="filled" type="submit" disabled={busy}>{mode==='register'?'ساخت حساب':'ورود'}</Button>
    {!firstUser&&<button type="button" className="auth-switch" onClick={()=>{setMode(mode==='login'?'register':'login');setError('')}}>{mode==='login'?'حساب ندارید؟ ثبت‌نام':'حساب دارید؟ ورود'}</button>}
  </form></main>
}
