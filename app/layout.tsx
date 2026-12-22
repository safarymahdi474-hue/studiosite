import './globals.css';
import localFont from 'next/font/local';

// MF Sadu is the primary Persian UI face; the supplied real weights keep
// buttons, tables and dense dashboard labels consistent.
const sadu = localFont({
  src: [
    { path: '../public/fonts/MF-Sadu-Regular.ttf', weight: '400', style: 'normal' },
    { path: '../public/fonts/MF-Sadu-Medium.ttf', weight: '500', style: 'normal' },
    { path: '../public/fonts/MF-Sadu-Bold.ttf', weight: '700', style: 'normal' },
  ],
  variable: '--font-sadu',
  display: 'swap',
  fallback: ['Tahoma', 'sans-serif'],
});

// Teshrin is reserved for display headings, not dense interface text.
const teshrin = localFont({
  src: [
    { path: '../public/fonts/Teshrin-Regular.otf', weight: '400', style: 'normal' },
    { path: '../public/fonts/Teshrin-Bold.otf', weight: '700', style: 'normal' },
  ],
  variable: '--font-teshrin',
  display: 'swap',
  fallback: ['MF Sadu', 'Tahoma', 'sans-serif'],
});
export const metadata={title:'VUNO Agency | فضای کار خلاق',description:'مدیریت یکپارچه پروژه‌ها، آرتیست‌ها و سفارش‌های آژانس'};
// Applies the saved theme (warm light by default) before the first paint.
const init="try{var t=localStorage.getItem('theme');document.documentElement.dataset.theme=t==='dark'?'dark':'light'}catch(e){}";
export default function Layout({children}:{children:React.ReactNode}){
  return <html lang="fa" dir="rtl" className={`${sadu.variable} ${teshrin.variable}`} suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:init}}/></head><body>
    {children}
  </body></html>
}
