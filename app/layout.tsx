import 'glisse/styles.css';
import './globals.css';
import {Vazirmatn} from 'next/font/google';
// Self-hosted at build time (no request to Google at runtime).
const vazir=Vazirmatn({subsets:['arabic','latin'],display:'swap',variable:'--font-vazir'});
export const metadata={title:'VUNO Agency | فضای کار خلاق',description:'مدیریت یکپارچه پروژه‌ها، آرتیست‌ها و سفارش‌های آژانس'};
// Applies the saved theme (dark by default) before the first paint.
const init="try{var t=localStorage.getItem('theme');document.documentElement.dataset.theme=t==='light'?'light':'dark'}catch(e){}";
export default function Layout({children}:{children:React.ReactNode}){
  return <html lang="fa" dir="rtl" className={vazir.variable} suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:init}}/></head><body>
    {children}
  </body></html>
}
