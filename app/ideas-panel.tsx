'use client';
import {useEffect,useState} from 'react';
import {Download,X,ExternalLink,Plus,Check} from 'lucide-react';

const fa=(n:any)=>Number(n||0).toLocaleString('fa-IR');
const day=(v:any)=>v?new Date(v).toLocaleDateString('fa-IR'):'—';
const CATS:[string,string][]=[['bag','کیف'],['shoe','کفش'],['hat','کلاه'],['watch','ساعت']];
const SORTS:[string,string][]=[['new','جدیدترین اضافه‌شده'],['used','استفاده‌شده'],['unused','استفاده‌نشده']];

export default function IdeasPanel({canManage}:{canManage:boolean}){
  const [ideas,setIdeas]=useState<any[]>([]),[bot,setBot]=useState<any>(null),[sort,setSort]=useState('new'),[cat,setCat]=useState('all');
  const [loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[adding,setAdding]=useState(false);
  const [error,setError]=useState(''),[info,setInfo]=useState('');

  async function load(){
    try{
      const r=await fetch('/api/ideas');
      if(r.status===401){location.href='/login';return}
      const d:any=await r.json();if(!r.ok)throw Error(d.error);
      setIdeas(d.ideas);setBot(d.bot);setLoaded(true);
    }catch(e:any){setError(e.message||'خطا در دریافت اطلاعات.');setLoaded(true)}
  }
  useEffect(()=>{load()},[]);

  async function post(body:any){
    const r=await fetch('/api/ideas',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const d:any=await r.json();if(!r.ok)throw Error(d.error);return d;
  }
  async function run(fn:()=>Promise<void>){
    if(busy)return;setBusy(true);setError('');setInfo('');
    try{await fn();await load()}catch(e:any){setError(e.message||'خطا در انجام عملیات.')}finally{setBusy(false)}
  }
  const download=(i:any)=>run(async()=>{
    await post({action:'use',id:i.id});
    const a=document.createElement('a');a.href='/api/ideas/image?id='+encodeURIComponent(i.id)+'&dl=1';a.download='';
    document.body.appendChild(a);a.click();a.remove();
  });
  const hide=(i:any)=>{if(confirm('این ایده حذف شود؟ دیگر هرگز نمایش داده نمی‌شود.'))run(async()=>{await post({action:'hide',id:i.id})})};
  const fetchNew=()=>run(async()=>{
    const d=await post({action:'fetch'});
    setInfo(d.added+' ایده‌ی جدید اضافه شد (از '+d.checked+' نتیجه بررسی‌شده).');
  });
  const add=(e:React.FormEvent<HTMLFormElement>)=>{
    e.preventDefault();const form=e.currentTarget;const fd=new FormData(form);
    run(async()=>{
      const r=await fetch('/api/ideas',{method:'POST',body:fd});
      const d:any=await r.json();if(!r.ok)throw Error(d.error);
      form.reset();setAdding(false);setInfo('ایده اضافه شد.');
    });
  };

  const used=(i:any)=>i.status==='used'?1:0;
  const sorted=ideas.filter(i=>cat==='all'||i.category===cat).sort((a,b)=>sort==='new'?b.created_at-a.created_at
    :sort==='used'?used(b)-used(a)||(b.used_at||0)-(a.used_at||0)||b.created_at-a.created_at
    :used(a)-used(b)||b.created_at-a.created_at);

  return <>
    <div className="tabs">
      <button className={cat==='all'?'chosen':''} onClick={()=>setCat('all')}>همه</button>
      {CATS.map(([k,l])=><button key={k} className={cat===k?'chosen':''} onClick={()=>setCat(k)}>{l}</button>)}
    </div>
    <div className="tabs">
      <span className="muted">ترتیب‌بندی:</span>
      {SORTS.map(([k,l])=><button key={k} className={sort===k?'chosen':''} onClick={()=>setSort(k)}>{l}</button>)}
      {canManage&&<button className="primary" disabled={busy} onClick={()=>setAdding(!adding)} style={{marginRight:'auto'}}><Plus size={16}/> افزودن لینک پینترست</button>}
      {canManage&&bot?.configured&&<button className="secondary" disabled={busy} onClick={fetchNew}>جستجوی ایده‌های جدید (Pixabay)</button>}
    </div>
    {canManage&&bot?.pinterest&&<div className="ideanote">آخرین اجرای ربات پینترست: {day(bot.pinterest.at)} — {fa(bot.pinterest.checked)} پین بررسی شد، {fa(bot.pinterest.sent)} مورد اضافه شد{bot.pinterest.blocked?' (پینترست دسترسی را مسدود کرد)':''}{bot.pinterest.error?' (خطا: '+bot.pinterest.error+')':''}{bot.pinterest.checked>0&&!bot.pinterest.statsFound?' — آمار پین‌ها خوانده نشد':''}</div>}
    {canManage&&bot?.configured&&bot?.last&&<div className="ideanote">آخرین اجرای ربات: {day(bot.last.at)} — {fa(bot.last.added)} مورد اضافه شد{bot.last.error?' (خطا: '+bot.last.error+')':''}</div>}
    {error&&<div className="error">{error}</div>}
    {info&&<div className="ideanote">{info}</div>}
    {adding&&<form className="panel ideaform" onSubmit={add}>
      <label>لینک پست پینترست<input name="url" type="url" dir="ltr" required placeholder="https://www.pinterest.com/pin/..."/></label>
      <label>دسته<select name="category" required defaultValue=""><option value="">انتخاب کنید</option>{CATS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
      <label>عنوان یا یادداشت (اختیاری)<input name="title" maxLength={200}/></label>
      <label>عکس با کیفیت (JPG، PNG یا WebP، حداکثر ۱۰ مگابایت)<input name="file" type="file" accept="image/jpeg,image/png,image/webp" required/></label>
      <button className="primary" disabled={busy}>ذخیره</button>
    </form>}
    {loaded&&!sorted.length&&<div className="panel empty"><b>هنوز ایده‌ای وجود ندارد</b><span>{canManage?'با «جستجوی ایده‌های جدید» یا «افزودن لینک پینترست» شروع کنید.':'به‌زودی ایده‌های جدید اضافه می‌شود.'}</span></div>}
    <div className="ideas">{sorted.map(i=><div className={'panel idea'+(i.status==='used'?' used':'')} key={i.id}>
      <img src={'/api/ideas/image?id='+encodeURIComponent(i.id)} loading="lazy" alt={i.title||'ایده تبلیغاتی'}/>
      <div className="ideabody">
        {i.title&&<b dir="auto">{i.title}</b>}
        <small>{(CATS.find(c=>c[0]===i.category)||['',''])[1]?(CATS.find(c=>c[0]===i.category) as string[])[1]+' · ':''}{i.source==='pixabay'?'بازدید '+fa(i.views)+' · لایک '+fa(i.likes)+' · دانلود '+fa(i.downloads):i.source==='pinterest'?'ذخیره '+fa(i.saves)+' · واکنش '+fa(i.likes)+' · نظر '+fa(i.comments):'افزوده‌شده دستی'} · {day(i.created_at)}</small>
        <a href={i.post_url} target="_blank" rel="noopener noreferrer" className="ideaLink"><ExternalLink size={14}/> مشاهده پست</a>
        {i.status==='used'&&<span className="usedtag"><Check size={13}/> استفاده‌شده توسط {i.used_by_name||'—'} · {day(i.used_at)}</span>}
        <div className="ideabtns">
          <button className="primary" disabled={busy} onClick={()=>download(i)}><Download size={16}/> دانلود</button>
          {canManage&&<button className="danger" disabled={busy} onClick={()=>hide(i)}><X size={16}/> حذف</button>}
          {canManage&&i.status==='used'&&<button className="secondary" disabled={busy} onClick={()=>run(async()=>{await post({action:'unuse',id:i.id})})}>لغو علامت</button>}
        </div>
      </div>
    </div>)}</div>
  </>
}
