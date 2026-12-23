import { WorkspaceHost } from "./workspace-host";
import "./globals.css";

export const metadata = {
  title: "VUNO Agency | فضای کار خلاق",
  description: "مدیریت یکپارچه پروژه‌ها، آرتیست‌ها و سفارش‌های آژانس",
};

// Set the saved theme before the first paint to avoid a light/dark flash.
const initTheme = `try {
  const saved = localStorage.getItem('theme');
  document.documentElement.dataset.theme = saved === 'dark' ? 'dark' : 'light';
} catch {}`;

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: initTheme }} />
        <link
          rel="preload"
          href="/fonts/zain-800.ttf"
          as="font"
          type="font/ttf"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/zain-500.ttf"
          as="font"
          type="font/ttf"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/mawzoon-regular.otf"
          as="font"
          type="font/otf"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        <WorkspaceHost>{children}</WorkspaceHost>
      </body>
    </html>
  );
}
