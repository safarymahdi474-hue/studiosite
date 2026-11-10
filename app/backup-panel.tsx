'use client';
import {useEffect,useState} from 'react';
import {Download,Archive} from 'lucide-react';

const mb=(n:number)=>(n/1048576).toLocaleString('fa-IR',{maximumFractionDigits:1})+' مگابایت';
const fa=(n:any)=>Number(n||0).toLocaleString('fa-IR');
const CONFIRM='بازگردانی';

export default function BackupPanel(){
  const [info,setInfo]=useState<any>(null),[file,setFile]=useState<File|null>(null),[word,setWord]=useState('');
  const [busy,setBusy]=useState(false),[pct,setPct]=useState(0),[msg,setMsg]=useState(''),[err,setErr]=useState('');

  useEffect(()=>{fetch('/api/backup?info=1').then(r=>r.ok?r.json():null).then(setInfo).catch(()=>{})},[]);

  function restore(){
    if(!file||word.trim()!==CONFIRM||busy)return;
    setBusy(true);setErr('');setMsg('');setPct(0);
    const x=new XMLHttpRequest();
    x.open('POST','/api/backup/restore');
    x.setRequestHeader('Content-Type','application/octet-stream');
    x.setRequestHeader('X-Confirm','restore');
    x.upload.onprogress=e=>{if(e.lengthComputable)setPct(Math.round(e.loaded/e.total*100))};
    x.onload=()=>{
      let d:any={};try{d=JSON.parse(x.responseText)}catch{}
      if(x.status===200){
        setMsg('بازگردانی انجام شد: '+fa(d.users)+' کاربر، '+fa(d.projects)+' پروژه، '+fa(d.ideas)+' ایده و '+fa(d.files)+' فایل. تا چند ثانیه‌ی دیگر به صفحه‌ی ورود می‌روید؛ با یکی از حساب‌های داخل بکاپ وارد شوید.');
        setTimeout(()=>{location.href='/login'},5000);
      }else{setErr(d.error||'بازگردانی ناموفق بود.');setBusy(false)}
    };
    x.onerror=()=>{setErr('ارتباط با سرور قطع شد. اطلاعات فعلی سایت را بررسی کنید.');setBusy(false)};
    x.send(file);
  }

  return <div className="backupgrid">
    <section className="panel backupcard">
      <h2><Archive size={20}/> بکاپ کامل از سایت</h2>
      <p>یک فایل فشرده که همه‌ی اطلاعات را دارد: کاربران و رمزها، پروژه‌ها، کارفرماها، امور مالی، فایل‌ها و عکس‌ها، پرامپت‌ها، اعلان‌ها و ایده‌های تبلیغاتی (با عکس‌هایشان).</p>
      {info&&<small>حجم تقریبی اطلاعات: دیتابیس {mb(info.dbBytes)} + {fa(info.files)} فایل ({mb(info.uploadBytes)})</small>}
      <a className="primary backupbtn" href="/api/backup"><Download size={18}/> دریافت بکاپ</a>
      <small>ساخت فایل ممکن است چند لحظه طول بکشد. فایل را جای امنی نگه دارید، چون شامل همه‌ی اطلاعات سایت است.</small>
    </section>

    <section className="panel backupcard">
      <h2>بازگردانی از بکاپ</h2>
      <div className="error">با بازگردانی، همه‌ی اطلاعات فعلی سایت با محتوای بکاپ جایگزین می‌شود. قبل از آن یک نسخه‌ی ایمنی از وضعیت فعلی روی سرور می‌ماند. بعد از بازگردانی باید با حساب‌های داخل بکاپ وارد شوید.</div>
      <label>فایل بکاپ (<span dir="ltr">.tar.gz</span>)<input type="file" accept=".gz,.tar.gz,application/gzip" disabled={busy} onChange={e=>setFile(e.target.files?.[0]||null)}/></label>
      <label>برای تأیید، کلمه‌ی «{CONFIRM}» را بنویسید<input value={word} disabled={busy} onChange={e=>setWord(e.target.value)} placeholder={CONFIRM}/></label>
      <button className="danger" disabled={busy||!file||word.trim()!==CONFIRM} onClick={restore}>{busy?(pct<100?'در حال آپلود… '+fa(pct)+'٪':'در حال بازگردانی…'):'بازگردانی بکاپ'}</button>
      {busy&&<div className="bar"><i style={{width:pct+'%'}}/></div>}
      {err&&<div className="error">{err}</div>}
      {msg&&<div className="ideanote">{msg}</div>}
    </section>
  </div>
}
