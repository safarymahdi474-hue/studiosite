import './globals.css';
import {WorkspaceDataProvider} from './workspace-state';
export const metadata={title:'VUNO Agency | فضای کار خلاق',description:'مدیریت یکپارچه پروژه‌ها، آرتیست‌ها و سفارش‌های آژانس'};
// Applies the saved theme (warm light by default) before the first paint.
const init="try{var t=localStorage.getItem('theme');document.documentElement.dataset.theme=t==='dark'?'dark':'light'}catch(e){}";
export default function Layout({children}:{children:React.ReactNode}){
  return <html lang="fa" dir="rtl" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:init}}/><link rel="preload" href="/fonts/zain-500.ttf" as="font" type="font/ttf" crossOrigin="anonymous"/><link rel="preload" href="/fonts/mawzoon-regular.otf" as="font" type="font/otf" crossOrigin="anonymous"/></head><body>
    <WorkspaceDataProvider>{children}</WorkspaceDataProvider>
  </body></html>
}
