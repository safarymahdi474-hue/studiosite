import 'glisse/styles.css';
import './globals.css';
import SpatialFX from './spatial-fx';
export const metadata={title:'VUNO Agency | فضای کار خلاق',description:'مدیریت یکپارچه پروژه‌ها، آرتیست‌ها و سفارش‌های آژانس'};
// Applies the saved theme before the first paint (no light-to-dark flash).
const themeInit="try{var t=localStorage.getItem('theme');document.documentElement.dataset.theme=t==='light'?'light':'dark'}catch(e){}";
export default function Layout({children}:{children:React.ReactNode}){
  return <html lang="fa" dir="rtl" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:themeInit}}/></head><body>
    <svg width="0" height="0" style={{position:'absolute'}} aria-hidden="true" focusable="false"><defs><filter id="vuno-lens" x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.008 0.012" numOctaves={2} seed={7} result="noise"/><feGaussianBlur in="noise" stdDeviation={3} result="soft"/><feDisplacementMap in="SourceGraphic" in2="soft" scale={22} xChannelSelector="R" yChannelSelector="G"/></filter></defs></svg>
    {children}<SpatialFX/>
  </body></html>
}
