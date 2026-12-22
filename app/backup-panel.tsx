'use client';
import {useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import {Download,Archive} from 'lucide-react';
import {Button,Progress} from '../components/vuno-ui';

const mb=(n:number)=>(n/1048576).toLocaleString('fa-IR',{maximumFractionDigits:1})+' مگابایت';
const fa=(n:any)=>Number(n||0).toLocaleString('fa-IR');
// Accepts «بازگردانی» typed with Arabic or Persian letters, or the English word "restore".
const norm=(s:string)=>s.replace(/[\u200c\u200e\u200f\s]/g,'').replace(/ي/g,'ی').replace(/ك/g,'ک').toLowerCase();
const okWord=(s:string)=>['بازگردانی','restore'].includes(norm(s));
const CHUNK=8*1024*1024;
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const describe=(status:number)=>status===0?'ارتباط با سرور قطع شد.':status===413?'حجم فایل برای سرور زیاد است.':status>=500?'سرور پاسخ نداد؛ دوباره امتحان کنید.':'خطا ('+fa(status)+').';
const randomId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');

function sendChunk(url:string,blob:Blob,onProgress:(loaded:number)=>void){
  return new Promise<{status:number,body:any}>(resolve=>{
    const x=new XMLHttpRequest();
    x.open('POST',url);
    x.setRequestHeader('Content-Type','application/octet-stream');
    x.setRequestHeader('X-Confirm','restore');
    x.upload.onprogress=e=>onProgress(e.loaded);
    x.onload=()=>{let b:any={};try{b=JSON.parse(x.responseText)}catch{}resolve({status:x.status,body:b})};
    x.onerror=()=>resolve({status:0,body:{}});
    x.send(blob);
  });
}

export default function BackupPanel(){
  const router=useRouter();
  const [info,setInfo]=useState<any>(null),[file,setFile]=useState<File|null>(null),[word,setWord]=useState('');
  const [busy,setBusy]=useState(false),[pct,setPct]=useState(0),[stage,setStage]=useState(''),[msg,setMsg]=useState(''),[err,setErr]=useState('');

  useEffect(()=>{fetch('/api/backup?info=1').then(r=>r.ok?r.json():null).then(setInfo).catch(()=>{})},[]);

  const fail=(m:string)=>{setErr(m);setBusy(false);setStage('')};

  async function restore(){
    if(!file||!file.size||!okWord(word)||busy)return;
    setBusy(true);setErr('');setMsg('');setPct(0);setStage('upload');
    try{
      const id=randomId();
      let off=0;
      while(off<file.size){
        const end=Math.min(off+CHUNK,file.size),blob=file.slice(off,end),start=off;
        let r={status:0,body:{} as any};
        for(let t=0;t<4;t++){
          r=await sendChunk('/api/backup/restore/chunk?id='+id+'&offset='+start,blob,l=>setPct(Math.min(99,Math.round((start+l)/file.size*100))));
          if(r.status===200)break;
          if(r.status>=400&&r.status<500&&r.status!==408&&r.status!==409)break;
          await sleep(1500*(t+1));
        }
        if(r.status!==200)return fail(r.body.error||describe(r.status));
        off=end;
      }
      setPct(100);setStage('restoring');
      const f=await fetch('/api/backup/restore?upload='+id,{method:'POST',headers:{'X-Confirm':'restore'}});
      const fd:any=await f.json().catch(()=>({}));
      if(f.status!==202)return fail(fd.error||describe(f.status));
      let misses=0;
      for(;;){
        await sleep(2000);
        try{
          const r=await fetch('/api/backup/restore?job='+fd.job);
          if(r.status===404)return fail('کار بازگردانی پیدا نشد؛ ممکن است سرور دوباره راه‌اندازی شده باشد. صفحه را رفرش کنید و وضعیت سایت را بررسی کنید.');
          const d:any=await r.json();
          misses=0;
          if(d.state==='done'){
            setMsg('بازگردانی انجام شد: '+fa(d.counts?.users)+' کاربر، '+fa(d.counts?.projects)+' پروژه، '+fa(d.counts?.ideas)+' ایده و '+fa(d.counts?.files)+' فایل. تا چند ثانیه‌ی دیگر به صفحه‌ی ورود می‌روید؛ با یکی از حساب‌های داخل بکاپ وارد شوید.'+(d.safety===false?' (نسخه‌ی ایمنی از وضعیت قبلی ساخته نشد، چون فضای Volume کم بود.)':''));
            setStage('');setTimeout(()=>{router.replace('/login')},5000);return;
          }
          if(d.state==='error')return fail(d.error||'بازگردانی ناموفق بود؛ اطلاعات فعلی سایت دست‌نخورده ماند.');
        }catch{if(++misses>=30)return fail('ارتباط با سرور قطع شد. بعد از چند دقیقه صفحه را رفرش کنید و وضعیت سایت را بررسی کنید.')}
      }
    }catch{fail('خطای غیرمنتظره؛ دوباره امتحان کنید.')}
  }

  return <div className="backupgrid">
    <section className="panel backupcard">
      <h2><Archive size={20}/> بکاپ کامل از سایت</h2>
      <p>یک فایل فشرده که همه‌ی اطلاعات را دارد: کاربران و رمزها، پروژه‌ها، کارفرماها، امور مالی، فایل‌ها و عکس‌ها، پرامپت‌ها، اعلان‌ها و ایده‌های تبلیغاتی (با عکس‌هایشان).</p>
      {info&&<small>حجم تقریبی اطلاعات: دیتابیس {mb(info.dbBytes)} + {fa(info.files)} فایل ({mb(info.uploadBytes)})</small>}
      <a className="vuno-button primary" href="/api/backup"><Download size={16}/>دریافت بکاپ</a>
      <small>ساخت فایل ممکن است چند لحظه طول بکشد. فایل را جای امنی نگه دارید، چون شامل همه‌ی اطلاعات سایت است.</small>
    </section>

    <section className="panel backupcard">
      <h2>بازگردانی از بکاپ</h2>
      <div className="error">با بازگردانی، همه‌ی اطلاعات فعلی سایت با محتوای بکاپ جایگزین می‌شود. قبل از آن یک نسخه‌ی ایمنی از وضعیت فعلی روی سرور می‌ماند. بعد از بازگردانی باید با حساب‌های داخل بکاپ وارد شوید.</div>
      <label>فایل بکاپ (<span dir="ltr">.tar.gz</span>)<input type="file" disabled={busy} onChange={e=>setFile(e.target.files?.[0]||null)}/></label>
      {file&&<small>{file.name} — {mb(file.size)}</small>}
      <label>برای تأیید، کلمه‌ی «بازگردانی» (یا <span dir="ltr">restore</span>) را بنویسید<input value={word} disabled={busy} onChange={e=>setWord(e.target.value)} placeholder="بازگردانی"/></label>
      <Button destructive disabled={busy||!file||!okWord(word)} onClick={restore}>{busy?(stage==='upload'?'در حال آپلود… '+fa(pct)+'٪':'در حال بازگردانی… (ممکن است چند دقیقه طول بکشد)'):'بازگردانی بکاپ'}</Button>
      {busy&&<Progress aria-label="پیشرفت" value={stage==='upload'?pct:undefined} max={100}/>}
      {err&&<div className="error">{err}</div>}
      {msg&&<div className="ideanote">{msg}</div>}
    </section>
  </div>
}
