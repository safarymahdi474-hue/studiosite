"use client";
import { uniqueRows } from "../lib/unique";
const invoiceUrl = (kind: string, id: string) =>
  "/api/invoices?" + new URLSearchParams({ kind, id }).toString();
function InvoiceLink({
  kind,
  id,
  label = "دانلود Excel",
}: {
  kind: string;
  id: string;
  label?: string;
}) {
  return (
    <a
      className="vuno-button secondary"
      download
      href={invoiceUrl(kind, id)}
      onClick={(e) => e.stopPropagation()}
    >
      {label}
    </a>
  );
}
import {
  memo,
  useLayoutEffect,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Layers,
  Users,
  Wallet,
  BookOpen,
  Sparkles,
  Bell,
  Settings,
  Plus,
  ArrowUpLeft,
  ChevronLeft,
  Menu,
  Sun,
  Moon,
  LogOut,
  Clock,
  Shield,
  Briefcase,
  X,
  Copy,
  Download,
  Lightbulb,
  Archive,
  Heart as HeartIcon,
  Receipt,
} from "lucide-react";
import { Button, Modal, SearchField } from "../components/vuno-ui";
import { APP_VERSION } from "../lib/version";
import { parseDate } from "../lib/format";
import { formatUsd } from "../lib/money";
import dynamic from "next/dynamic";
const IdeasPanel = dynamic(() => import("./ideas-panel"), {
  loading: () => <div className="skeleton" style={{ height: 320 }} />,
});
const BackupPanel = dynamic(() => import("./backup-panel"), {
  loading: () => <div className="skeleton" style={{ height: 240 }} />,
});
const nav = [
  ["dashboard", "نمای کلی", LayoutDashboard],
  ["projects", "همه پروژه‌ها", Layers],
  ["mine", "پروژه‌های من", Briefcase],
  ["employers", "کارفرماها", Users],
  ["invoices", "امور مالی", Wallet],
  ["artist-invoices", "فاکتور آرتیست‌ها", Receipt],
  ["prompts", "کتابخانه پرامپت", BookOpen],
  ["assets", "آرشیو خلاقیت", Sparkles],
  ["ideas", "ایده‌های تبلیغاتی", Lightbulb],
  ["hearts", "قلب‌ها و جریمه", HeartIcon],
  ["admin", "مدیریت اعضا", Shield],
  ["backup", "پشتیبان‌گیری", Archive],
  ["notifications", "اعلان‌ها", Bell],
  ["settings", "تنظیمات", Settings],
] as const;
const states: any = {
  ready: "آماده دریافت",
  working: "در حال انجام",
  review: "در انتظار بررسی",
  revision: "نیازمند اصلاح",
  done: "تکمیل‌شده",
  cancelled: "لغوشده",
};
const priorities: any = {
  urgent: "فوری",
  high: "بالا",
  normal: "عادی",
  low: "پایین",
};
const num = (n: any) => new Intl.NumberFormat("fa-IR").format(n || 0);
const usd = formatUsd;
const date = (v: any) => {
  const d = parseDate(v);
  return d ? d.toLocaleDateString("fa-IR") : "—";
};
const roleNames: any = { admin: "مدیر", staff: "سفارش‌گذار", artist: "آرتیست" };
const categories: any = {
  photo_set: "عکس مجموعه",
  studio: "استودیویی",
  multi_concept: "مولتی کانسپت",
  multi_shot: "مولتی شات",
  single_shot: "سینگل شات",
};
const HEART = [
  ".kkk.kkk.",
  "kwwrkrrrk",
  "kwrrrrrrk",
  "krrrrrrrk",
  ".krrrrrk.",
  "..krrrk..",
  "...krk...",
  "....k....",
];
const heartPath = (full: boolean) => {
  const by: Record<string, string> = {};
  HEART.forEach((row, y) =>
    row.split("").forEach((c, x) => {
      if (c === ".") return;
      const col =
        c === "k"
          ? "#1d0b0b"
          : !full
            ? "#4a4a52"
            : c === "w"
              ? "#ff9a9a"
              : "#e0242c";
      by[col] = (by[col] || "") + `M${x} ${y}h1v1h-1z`;
    }),
  );
  return Object.entries(by);
};
const HEART_FULL = heartPath(true),
  HEART_GONE = heartPath(false);
const Heart = memo(function Heart({ full, k }: { full: boolean; k: number }) {
  return (
    <svg
      className={"heart " + (full ? "full" : "gone")}
      style={{ ["--k" as any]: k }}
      viewBox="0 0 9 8"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {(full ? HEART_FULL : HEART_GONE).map(([c, d]) => (
        <path key={c} d={d} fill={c} />
      ))}
    </svg>
  );
});
const Hearts = memo(function Hearts({
  n,
  max = 10,
}: {
  n: number;
  max?: number;
}) {
  return (
    <div
      className={"hearts" + (n > 0 && n <= 3 ? " low" : "")}
      role="img"
      aria-label={n + " قلب از " + max}
    >
      {Array.from({ length: max }, (_, i) => (
        <Heart key={i} k={i} full={i < n} />
      ))}
    </div>
  );
});
let audioCtx: AudioContext | null = null;
async function whipSound(): Promise<boolean> {
  try {
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return false;
    audioCtx = audioCtx || new AC();
    const c = audioCtx;
    if (c.state === "suspended") await c.resume();
    if ((c.state as string) !== "running") return false;
    const t0 = c.currentTime,
      sr = c.sampleRate;
    const noise = (sec: number) => {
      const b = c.createBuffer(1, Math.ceil(sr * sec), sr),
        d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const s = c.createBufferSource();
      s.buffer = b;
      return s;
    };
    const sw = noise(0.25),
      bp = c.createBiquadFilter(),
      g1 = c.createGain();
    bp.type = "bandpass";
    bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(400, t0);
    bp.frequency.exponentialRampToValueAtTime(5000, t0 + 0.2);
    g1.gain.setValueAtTime(0.0001, t0);
    g1.gain.exponentialRampToValueAtTime(0.35, t0 + 0.18);
    g1.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
    sw.connect(bp);
    bp.connect(g1);
    g1.connect(c.destination);
    sw.start(t0);
    const tc = t0 + 0.2,
      ck = noise(0.3),
      hp = c.createBiquadFilter(),
      g2 = c.createGain();
    hp.type = "highpass";
    hp.frequency.value = 1800;
    g2.gain.setValueAtTime(1, tc);
    g2.gain.exponentialRampToValueAtTime(0.0001, tc + 0.18);
    ck.connect(hp);
    hp.connect(g2);
    g2.connect(c.destination);
    ck.start(tc);
    const o = c.createOscillator(),
      g3 = c.createGain();
    o.frequency.setValueAtTime(180, tc);
    o.frequency.exponentialRampToValueAtTime(40, tc + 0.12);
    g3.gain.setValueAtTime(0.6, tc);
    g3.gain.exponentialRampToValueAtTime(0.0001, tc + 0.14);
    o.connect(g3);
    g3.connect(c.destination);
    o.start(tc);
    o.stop(tc + 0.15);
    return true;
  } catch {
    return false;
  }
}
export default function Workspace({ section }: { section: string }) {
  const router = useRouter();
  const [data, S] = useState<any>(null),
    [error, E] = useState(""),
    [busy, B] = useState(false),
    [modal, M] = useState(""),
    [selected, P] = useState<any>(null),
    [search, Q] = useState(""),
    [filter, F] = useState("all"),
    [category, C] = useState("همه"),
    [sort, T] = useState("new"),
    [dark, D] = useState<boolean | null>(null),
    [open, O] = useState(false),
    [toast, N] = useState("");
  const [photos, setPhotos] = useState<
      { file: File; url: string; done: boolean }[]
    >([]),
    [createdProject, setCreatedProject] = useState(""),
    [uploadProgress, setUploadProgress] = useState("");
  const photoUrls = useRef<string[]>([]);
  const [catFilter, setCatFilter] = useState("all"),
    [whipNote, setWhipNote] = useState(false),
    [flash, setFlash] = useState(false);
  const whipBusy = useRef(false);
  const [openInv, setOpenInv] = useState(""),
    [penaltyDraft, setPenaltyDraft] = useState<string | null>(null),
    [libSort, setLibSort] = useState("new");
  useEffect(
    () => () => {
      photoUrls.current.forEach((url) => URL.revokeObjectURL(url));
    },
    [],
  );
  function clearPhotos() {
    photoUrls.current.forEach((url) => URL.revokeObjectURL(url));
    photoUrls.current = [];
    setPhotos([]);
    setCreatedProject("");
    setUploadProgress("");
  }
  function pickPhotos(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (
      files.some(
        (f) =>
          !["image/jpeg", "image/png"].includes(f.type) ||
          !f.size ||
          f.size > 20 * 1024 * 1024,
      )
    ) {
      E("عکس‌ها باید JPG یا PNG و هرکدام حداکثر ۲۰ مگابایت باشند.");
      return;
    }
    E("");
    setPhotos((prev) => [
      ...prev,
      ...files.map((file) => {
        const url = URL.createObjectURL(file);
        photoUrls.current.push(url);
        return { file, url, done: false };
      }),
    ]);
  }
  async function createProject(b: any) {
    if (busy) return;
    B(true);
    E("");
    let project = createdProject;
    try {
      if (!project) {
        const r = await fetch("/api/data", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...b, action: "project" }),
        });
        const d: any = await r.json();
        if (!r.ok) throw Error(d.error);
        project = d.projectId;
        setCreatedProject(project);
      }
      for (const [i, photo] of photos.entries()) {
        if (photo.done) continue;
        setUploadProgress(
          `در حال بارگذاری عکس ${num(i + 1)} از ${num(photos.length)}`,
        );
        const body = new FormData();
        body.set("project", project);
        body.set("file", photo.file);
        const r = await fetch("/api/files", { method: "POST", body });
        const d: any = await r.json();
        if (!r.ok) throw Error(`${photo.file.name}: ${d.error}`);
        setPhotos((prev) =>
          prev.map((p) => (p.url === photo.url ? { ...p, done: true } : p)),
        );
      }
      await load();
      M("");
      clearPhotos();
      N("پروژه و عکس‌ها با موفقیت ذخیره شدند");
      setTimeout(() => N(""), 4000);
    } catch (e: any) {
      E(
        (project
          ? "پروژه ثبت شده است؛ برای عکس‌های باقی‌مانده دوباره تلاش کنید. "
          : "") + e.message,
      );
    } finally {
      B(false);
      setUploadProgress("");
    }
  }
  const latestLoad = useRef(0);
  async function load() {
    const request = ++latestLoad.current;
    try {
      const r = await fetch("/api/data");
      if (request !== latestLoad.current) return;
      if (r.status === 401) {
        router.replace("/login");
        return;
      }
      const d: any = await r.json();
      if (!r.ok) throw Error(d.error);
      if (request === latestLoad.current) {
        for (const key of [
          "projects",
          "employers",
          "users",
          "invoices",
          "artistInvoices",
          "artistItems",
          "library",
          "notifications",
          "requests",
          "files",
          "board",
          "audit",
        ]) {
          if (Array.isArray(d[key])) d[key] = uniqueRows(d[key]);
        }
        S(d);
      }
    } catch (e: any) {
      if (request === latestLoad.current) E(e.message);
    }
  }
  useEffect(() => {
    void load();
  }, [section]);
  useEffect(() => {
    D(document.documentElement.dataset.theme === "dark");
  }, []);
  useEffect(() => {
    if (dark === null) return;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    try {
      localStorage.setItem("theme", dark ? "dark" : "light");
    } catch {}
  }, [dark]);
  async function act(b: any) {
    B(true);
    E("");
    try {
      const r = await fetch("/api/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(b),
      });
      const d: any = await r.json();
      if (!r.ok) throw Error(d.error);
      if (d.file) {
        setPeriod("all");
        const a = document.createElement("a");
        a.href = invoiceUrl(d.file.kind, d.file.id);
        a.download = "";
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      await load();
      M("");
      N("تغییرات با موفقیت ذخیره شد");
      setTimeout(() => N(""), 3000);
      return true;
    } catch (e: any) {
      E(e.message);
      return false;
    } finally {
      B(false);
    }
  }
  const manualId = useRef("");
  function submit(e: any) {
    e.preventDefault();
    const b: any = Object.fromEntries(new FormData(e.target));
    if (modal === "project") createProject(b);
    else
      act({
        ...b,
        action: modal,
        id: selected?.id,
        requestId: modal === "artist_item_add" ? manualId.current : undefined,
      });
  }
  const u = data?.user,
    admin = u?.roles.includes("admin"),
    staff = admin || u?.roles.includes("staff");
  const projects = useMemo(() => {
    const list = (data?.projects || []).filter(
      (p: any) =>
        (section !== "mine" || p.artist_id === u?.id) &&
        (!search.trim() ||
          `${p.title} ${p.employer_name}`
            .toLowerCase()
            .includes(search.trim().toLowerCase())) &&
        (filter === "all" || p.status === filter) &&
        (catFilter === "all" || p.category === catFilter),
    );
    if (sort === "priority")
      list.sort(
        (a: any, b: any) =>
          ["urgent", "high", "normal", "low"].indexOf(a.priority) -
          ["urgent", "high", "normal", "low"].indexOf(b.priority),
      );
    if (sort === "deadline")
      list.sort((a: any, b: any) =>
        (a.deadline || "9999").localeCompare(b.deadline || "9999"),
      );
    return list;
  }, [data?.projects, section, u?.id, search, filter, catFilter, sort]);
  const isArtist = !!u && u.roles.includes("artist") && !admin;
  const isArt = (m: any) =>
    m.status === "active" &&
    m.roles.split(",").includes("artist") &&
    !m.roles.split(",").includes("admin");
  const setUser = (m: any, status: string, roles: string[]) => {
    if (
      m.roles.split(",").includes("admin") &&
      !confirm("«" + m.name + "» مدیر است. نقش او تغییر کند؟")
    )
      return;
    act({ action: "user", id: m.id, status, roles });
  };
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(30);
  const [period, setPeriod] = useState("all");
  const previous = useRef(section);
  const resetProjects = () => {
    Q("");
    F("all");
    setCatFilter("all");
    T("new");
  };
  const filtered = !!search.trim() || filter !== "all" || catFilter !== "all";
  const matches = (...values: unknown[]) =>
    values.join(" ").toLowerCase().includes(query.trim().toLowerCase());
  useLayoutEffect(() => {
    if (previous.current === section) return;
    previous.current = section;
    O(false);
    M("");
    P(null);
    E("");
    C("همه");
    setQuery("");
    setPeriod("all");
    setOpenInv("");
    setPenaltyDraft(null);
    setLibSort("new");
    resetProjects();
    window.scrollTo(0, 0);
    document
      .querySelector<HTMLElement>(".pagehead h1")
      ?.focus({ preventScroll: true });
  }, [section]);
  useEffect(() => {
    setLimit(30);
  }, [section, search, filter, catFilter, sort]);
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") O(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape" && modal && !busy) M("");
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [modal, busy]);
  async function poll() {
    try {
      const r = await fetch("/api/data?lite=1");
      if (r.status === 401) {
        router.replace("/login");
        return;
      }
      if (r.ok) {
        const d = await r.json();
        S((prev: any) =>
          prev
            ? {
                ...prev,
                user: d.user,
                notifications: uniqueRows(d.notifications || []),
              }
            : prev,
        );
      }
    } catch {}
  }
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") poll();
    }, 20000);
    const v = () => {
      if (document.visibilityState === "visible") poll();
    };
    document.addEventListener("visibilitychange", v);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", v);
    };
  }, []);
  async function tryWhip() {
    if (whipBusy.current) return false;
    whipBusy.current = true;
    try {
      if (!(await whipSound())) return false;
      setWhipNote(false);
      setFlash(true);
      setTimeout(() => setFlash(false), 1000);
      N("شما شلاق خوردید!");
      setTimeout(() => N(""), 4000);
      await fetch("/api/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "whip_ack" }),
      });
      await poll();
      return true;
    } finally {
      whipBusy.current = false;
    }
  }
  useEffect(() => {
    if (!(isArtist && u?.whips > 0)) return;
    let done = false;
    const events = ["pointerdown", "keydown", "touchstart"] as const;
    const cleanup = () =>
      events.forEach((e) => window.removeEventListener(e, onGesture));
    async function onGesture() {
      if (await tryWhip()) {
        done = true;
        cleanup();
      }
    }
    (async () => {
      if (await tryWhip()) {
        done = true;
        return;
      }
      if (!done) {
        setWhipNote(true);
        events.forEach((e) => window.addEventListener(e, onGesture));
      }
    })();
    return cleanup;
  }, [isArtist, u?.whips]);
  const start = (m: string, p: any = null) => {
    if (m === "artist_item_add") manualId.current = crypto.randomUUID();
    clearPhotos();
    P(p);
    M(m);
    E("");
  };
  const clients = (data?.employers || []).filter((e: any) =>
    matches(e.name, e.phone),
  );
  const members = (data?.users || []).filter((m: any) =>
    matches(m.name, m.email),
  );
  const library = (data?.library || []).filter(
    (l: any) =>
      (section === "prompts" ? l.kind === "prompt" : l.kind !== "prompt") &&
      (category === "همه" || l.category === category) &&
      matches(l.title, l.prompt, l.user_name),
  );
  const activeArtists = (data?.artistInvoices || []).filter(
    (i: any) => i.status === "open" && i.count > 0,
  );
  const invoices = (data?.invoices || []).filter(
    (i: any) =>
      period === "all" || (period === "open") === (i.status === "open"),
  );
  const finder = (label: string) => (
    <div className="finder">
      <SearchField
        aria-label={label}
        placeholder={label}
        value={query}
        onValueChange={setQuery}
      />
      {query && <Button onClick={() => setQuery("")}>پاک کردن</Button>}
    </div>
  );
  const title = nav.find((n) => n[0] === section)?.[1] || "نمای کلی";
  return (
    <div className="shell">
      {open && (
        <button
          className="sidebar-scrim"
          type="button"
          aria-label="بستن منو"
          onClick={() => O(false)}
        />
      )}
      <aside className={open ? "sidebar open" : "sidebar"}>
        <Link
          className="brand"
          href="/"
          aria-label="VUNO Agency"
          onClick={() => O(false)}
        >
          <img
            className="logo logo-black"
            src="/logo-black.png"
            alt="VUNO Agency"
          />
          <img
            className="logo logo-white"
            src="/logo-white.png"
            alt="VUNO Agency"
          />
          <span className="ver">نسخه {APP_VERSION}</span>
        </Link>
        <nav aria-label="بخش‌های فضای کار">
          {nav
            .filter(
              (n) =>
                (!["admin", "invoices", "artist-invoices", "backup"].includes(
                  n[0],
                ) ||
                  admin) &&
                (n[0] !== "employers" || staff),
            )
            .map(([key, label, Icon]) => (
              <Link
                aria-current={section === key ? "page" : undefined}
                data-group={
                  ["prompts", "hearts", "notifications"].includes(key) ||
                  undefined
                }
                key={key}
                className={section === key ? "active" : ""}
                href={key === "dashboard" ? "/" : `/${key}`}
                onClick={() => O(false)}
              >
                <Icon size={19} />
                {label}
                {key === "notifications" &&
                  data?.notifications?.some((n: any) => !n.read) && <i />}
              </Link>
            ))}
        </nav>
        <Link className="account" href="/settings" onClick={() => O(false)}>
          <span className="avatar">{u?.name?.[0] || "آ"}</span>
          <span>
            {u?.name || "حساب کاربری"}
            <small>{admin ? "مدیر آژانس" : "عضو تیم"}</small>
          </span>
          <Settings size={17} />
        </Link>
      </aside>
      <main>
        <header>
          <div className="crumb">
            <Button
              className="mobile"
              aria-expanded={open}
              aria-label="منو"
              icon={<Menu />}
              onClick={() => O(!open)}
            />
            فضای کاری <ChevronLeft size={14} />
            <b>{title}</b>
          </div>
          <div className="headtools">
            <span className="today">
              {new Date().toLocaleDateString("fa-IR", {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
            </span>
            <Button
              aria-label="تغییر پوسته"
              icon={dark ? <Sun /> : <Moon />}
              onClick={() => D(!dark)}
            />
            <Button
              aria-label="اعلان‌ها"
              icon={<Bell />}
              onClick={() => router.push("/notifications")}
            />
            {isArtist && <Hearts n={u.hearts} />}
            <span className="avatar small">{u?.name?.[0] || "آ"}</span>
          </div>
        </header>
        <div className="content" data-section={section}>
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          {flash && <div className="whipflash" />}
          {toast && (
            <div className="toast" role="status">
              ✓ {toast}
            </div>
          )}
          {whipNote && (
            <div className="error" role="alert">
              شما شلاق خوردید! برای پخش صدا یک بار روی صفحه کلیک کنید.
            </div>
          )}
          {isArtist && u.hearts <= 0 && (
            <div className="error">
              همه قلب‌های شما تمام شده است. مدیر باید آن‌ها را ریست کند.
            </div>
          )}
          {!data ? (
            error ? (
              <div className="empty">
                <Clock />
                دریافت اطلاعات ناموفق بود.
                <Button
                  onClick={() => {
                    E("");
                    load();
                  }}
                >
                  تلاش دوباره
                </Button>
              </div>
            ) : (
              <div
                className="skeletons"
                aria-busy="true"
                aria-label="در حال دریافت اطلاعات"
              >
                <div className="skeleton" style={{ height: 150 }} />
                <div className="skeleton" style={{ height: 90 }} />
                <div className="skeleton" style={{ height: 260 }} />
              </div>
            )
          ) : u.status !== "active" ? (
            <div className="empty">
              <Shield size={42} />
              <h2>درخواست عضویت شما ثبت شد</h2>
              <p>پس از تأیید مدیر، فضای کاری در دسترس قرار می‌گیرد.</p>
            </div>
          ) : (
            <>
              <div className="scene" key={section}>
                <div className="pagehead">
                  <div>
                    <h1 tabIndex={-1}>{title}</h1>
                    {section === "dashboard" && (
                      <p>سلام {u.name}، این وضعیت امروز پروژه‌های تیم است.</p>
                    )}
                  </div>
                  {staff &&
                    ["dashboard", "projects", "mine"].includes(section) && (
                      <Button
                        variant="filled"
                        icon={<Plus />}
                        onClick={() => start("project")}
                      >
                        ثبت پروژه جدید
                      </Button>
                    )}
                  {section === "employers" && staff && (
                    <Button
                      variant="filled"
                      icon={<Plus />}
                      onClick={() => start("employer")}
                    >
                      کارفرمای جدید
                    </Button>
                  )}
                  {["prompts", "assets"].includes(section) && (
                    <Button
                      variant="filled"
                      icon={<Plus />}
                      onClick={() => start("library")}
                    >
                      افزودن به کتابخانه
                    </Button>
                  )}
                </div>
                {section === "dashboard" && (
                  <>
                    <section className="overview" aria-label="وضعیت پروژه‌ها">
                      <div className="stats">
                        {[
                          ["همه پروژه‌ها", data.projects.length],
                          [
                            "در حال انجام",
                            data.projects.filter(
                              (p: any) => p.status === "working",
                            ).length,
                          ],
                          [
                            "منتظر بررسی",
                            data.projects.filter(
                              (p: any) => p.status === "review",
                            ).length,
                          ],
                          [
                            "تکمیل‌شده",
                            data.projects.filter(
                              (p: any) => p.status === "done",
                            ).length,
                          ],
                        ].map(([t, n]: any) => (
                          <div className="stat" key={t}>
                            <span>{t}</span>
                            <strong>{num(n)}</strong>
                            <span className="meter" aria-hidden="true">
                              <i
                                style={{
                                  width:
                                    (100 * n) /
                                      Math.max(1, data.projects.length) +
                                    "%",
                                }}
                              />
                            </span>
                          </div>
                        ))}
                      </div>
                    </section>
                  </>
                )}
                {["dashboard", "projects", "mine"].includes(section) && (
                  <section className="panel">
                    <div className="panelhead">
                      <h2>
                        {section === "dashboard"
                          ? "پروژه‌های اخیر"
                          : "میز پروژه‌ها"}{" "}
                        <small>{num(projects.length)} پروژه</small>
                      </h2>
                      {section === "dashboard" && (
                        <Link href="/projects">
                          مشاهده همه <ChevronLeft size={15} />
                        </Link>
                      )}
                    </div>
                    <div className="filters">
                      {(filtered || sort !== "new") && (
                        <Button variant="ghost" onClick={resetProjects}>
                          پاک کردن فیلترها
                        </Button>
                      )}
                      <SearchField
                        aria-label="جست‌وجو"
                        placeholder="جست‌وجوی پروژه یا کارفرما…"
                        value={search}
                        onValueChange={Q}
                      />
                      <select
                        aria-label="وضعیت پروژه"
                        value={filter}
                        onChange={(e) => F(e.target.value)}
                      >
                        <option value="all">همه وضعیت‌ها</option>
                        {Object.entries(states).map(([k, v]: any) => (
                          <option value={k} key={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="دسته پروژه"
                        value={catFilter}
                        onChange={(e) => setCatFilter(e.target.value)}
                      >
                        <option value="all">همه دسته‌ها</option>
                        {Object.entries(categories).map(([k, v]: any) => (
                          <option value={k} key={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="ترتیب پروژه‌ها"
                        value={sort}
                        onChange={(e) => T(e.target.value)}
                      >
                        <option value="new">جدیدترین</option>
                        <option value="priority">اولویت</option>
                        <option value="deadline">مهلت تحویل</option>
                      </select>
                    </div>
                    {projects.length ? (
                      <div className="tablewrap project-list">
                        <table aria-label="پروژه‌ها">
                          <thead>
                            <tr>
                              <th>عنوان پروژه / کارفرما</th>
                              <th>دسته‌بندی</th>
                              <th>وضعیت</th>
                              <th>اولویت</th>
                              <th>مهلت تحویل</th>
                              <th>آرتیست</th>
                              <th />
                            </tr>
                          </thead>
                          <tbody>
                            {projects
                              .slice(0, section === "dashboard" ? 5 : limit)
                              .map((p: any) => (
                                <tr key={p.id}>
                                  <td>
                                    <button
                                      className="titlebutton"
                                      onClick={() => start("detail", p)}
                                    >
                                      {p.title}
                                    </button>
                                    <small>{p.employer_name}</small>
                                  </td>
                                  <td>{categories[p.category] || "—"}</td>
                                  <td>
                                    <span className={`status ${p.status}`}>
                                      {states[p.status]}
                                    </span>
                                  </td>
                                  <td>
                                    <span className={`priority ${p.priority}`}>
                                      ● {priorities[p.priority]}
                                    </span>
                                  </td>
                                  <td data-field="مهلت">{date(p.deadline)}</td>
                                  <td data-field="آرتیست">
                                    {p.artist_name || "تخصیص نیافته"}
                                  </td>
                                  <td>
                                    <Button
                                      aria-label="جزئیات پروژه"
                                      icon={<ArrowUpLeft />}
                                      onClick={() => start("detail", p)}
                                    />
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                        {section !== "dashboard" && projects.length > limit && (
                          <Button
                            className="more"
                            onClick={() => setLimit((v) => v + 30)}
                          >
                            نمایش پروژه‌های بیشتر
                          </Button>
                        )}
                      </div>
                    ) : filtered ? (
                      <div className="empty">
                        <h3>پروژه‌ای با این فیلترها پیدا نشد</h3>
                        <Button onClick={resetProjects}>نمایش همه</Button>
                      </div>
                    ) : (
                      <div className="empty">
                        <Layers size={34} />
                        <h3>جای اولین پروژه شما اینجاست</h3>
                        <p>
                          با ثبت یک کارفرما و پروژه، جریان کار تیم را آغاز کنید.
                        </p>
                        {staff && (
                          <Button onClick={() => start("employer")}>
                            ثبت اولین کارفرما <Plus size={16} />
                          </Button>
                        )}
                      </div>
                    )}
                  </section>
                )}
                {section === "dashboard" && (
                  <div className="bottomgrid">
                    <Link className="feature" href="/prompts">
                      <div className="featureIcon">
                        <BookOpen />
                      </div>
                      <div>
                        <h3>ایده‌های خوب را نگه دارید</h3>
                        <p>پرامپت‌های تست‌شده، برای نتیجه‌های بهتر.</p>
                      </div>
                      <ArrowUpLeft />
                    </Link>
                    <Link className="feature" href="/assets">
                      <div className="featureIcon peach">
                        <Sparkles />
                      </div>
                      <div>
                        <h3>آرشیو خلاقیت تیم</h3>
                        <p>کاراکترها و لباس‌ها، در یک فضای مشترک.</p>
                      </div>
                      <ArrowUpLeft />
                    </Link>
                  </div>
                )}
                {section === "employers" && (
                  <>
                    {finder("جست‌وجوی نام یا تلفن کارفرما")}
                    <div className="cards">
                      {clients.map((e: any) => (
                        <div className="panel employer" key={e.id}>
                          <span className="statIcon purple">
                            <Briefcase />
                          </span>
                          <h3>{e.name}</h3>
                          <p dir="ltr">{e.phone || "—"}</p>
                          <p>{e.notes}</p>
                          <small>
                            {num(
                              data.projects.filter(
                                (p: any) => p.employer_id === e.id,
                              ).length,
                            )}{" "}
                            پروژه مرتبط
                          </small>
                        </div>
                      ))}
                      {!clients.length && (
                        <div className="empty">
                          {query
                            ? "کارفرمایی پیدا نشد"
                            : "هنوز کارفرمایی ثبت نشده است."}
                        </div>
                      )}
                    </div>
                  </>
                )}
                {section === "invoices" && admin && (
                  <section className="panel">
                    <div className="panelhead">
                      <h2>دوره‌های مالی</h2>
                      <span>مبالغ به دلار</span>
                    </div>
                    <div className="periods">
                      {[
                        ["all", "همه"],
                        ["open", "جاری"],
                        ["closed", "بایگانی"],
                      ].map(([id, label]) => (
                        <button
                          key={id}
                          aria-pressed={period === id}
                          onClick={() => setPeriod(id)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    {!invoices.length && !!data.invoices.length && (
                      <p className="empty">در این بخش فاکتوری نیست.</p>
                    )}
                    {invoices.map((i: any) => (
                      <div className="row" key={i.id}>
                        <div>
                          <b>{i.employer_name}</b>
                          <small>
                            {date(i.created)} • {num(i.count)} ردیف •{" "}
                            {i.status === "open"
                              ? "دوره جاری"
                              : "بسته‌شده در " + date(i.closed)}
                          </small>
                        </div>
                        <strong dir="ltr">{usd(i.total)}</strong>
                        {i.status === "closed" && (
                          <InvoiceLink kind="customer" id={i.id} />
                        )}
                        {i.status === "open" && i.count > 0 && (
                          <Button
                            disabled={busy}
                            onClick={() => {
                              if (
                                confirm(
                                  `فاکتور ${i.employer_name} به مبلغ ${usd(i.total)} بسته و بایگانی شود؟ سوابق حذف نمی‌شوند و بازگشایی در این نسخه ممکن نیست.`,
                                )
                              )
                                act({
                                  action: "close",
                                  id: i.id,
                                  total: i.total,
                                  count: i.count,
                                });
                            }}
                          >
                            بستن دوره
                          </Button>
                        )}
                      </div>
                    ))}
                    {!data.invoices.length && (
                      <div className="empty">
                        <Wallet />
                        <p>
                          با تأیید اولین تحویل، فاکتور کارفرما ساخته می‌شود.
                        </p>
                      </div>
                    )}
                  </section>
                )}
                {["prompts", "assets"].includes(section) && (
                  <>
                    {finder("جست‌وجوی عنوان، متن یا نویسنده")}
                    <div className="tabs">
                      {(section === "prompts"
                        ? ["همه", "کفش", "کیف", "کلاه", "ساعت", "لباس"]
                        : ["همه", "کاراکتر", "لباس"]
                      ).map((c) => (
                        <button
                          className={category === c ? "chosen" : ""}
                          onClick={() => C(c)}
                          key={c}
                        >
                          {c}
                        </button>
                      ))}
                      <select
                        aria-label="ترتیب کتابخانه"
                        value={libSort}
                        onChange={(e) => setLibSort(e.target.value)}
                      >
                        <option value="new">جدیدترین</option>
                        <option value="most">بیشترین کپی</option>
                        <option value="least">کمترین کپی</option>
                      </select>
                    </div>
                    <div className="cards">
                      {library
                        .sort((a: any, b: any) =>
                          libSort === "most"
                            ? b.copies - a.copies
                            : libSort === "least"
                              ? a.copies - b.copies
                              : b.created.localeCompare(a.created),
                        )
                        .map((l: any) => (
                          <article className="panel library" key={l.id}>
                            <div className="librarytop">
                              <Sparkles />
                              <span>{l.category}</span>
                            </div>
                            <h3>{l.title}</h3>
                            <p className="prompttext" dir="auto">
                              {l.prompt}
                            </p>
                            <small>
                              {l.user_name} • {num(l.copies)} بار کپی
                            </small>
                            <Button
                              icon={<Copy />}
                              disabled={busy}
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(l.prompt);
                                  await act({ action: "copy", id: l.id });
                                } catch {
                                  E("امکان کپی فراهم نشد.");
                                }
                              }}
                            >
                              کپی پرامپت
                            </Button>
                          </article>
                        ))}
                    </div>
                    {!library.length && (
                      <div className="empty">
                        <BookOpen />
                        <h3>موردی پیدا نشد</h3>
                        <p>دسته یا عبارت جست‌وجو را تغییر دهید.</p>
                      </div>
                    )}
                  </>
                )}
                {section === "admin" && admin && (
                  <>
                    <section className="panel">
                      <div className="panelhead">
                        <h2>اعضای فضای کار</h2>
                        <Button
                          variant="filled"
                          icon={<Plus />}
                          onClick={() => start("add_admin")}
                        >
                          افزودن مدیر
                        </Button>
                      </div>
                      {finder("جست‌وجوی نام یا ایمیل عضو")}
                      {!members.length && (
                        <p className="empty">عضوی پیدا نشد</p>
                      )}
                      {members.map((m: any) => (
                        <div className="row memberrow" key={m.id}>
                          <div>
                            <b>{m.name}</b>
                            <small>
                              {m.email} •{" "}
                              {m.status === "active"
                                ? "فعال"
                                : "در انتظار / رد شده"}
                            </small>
                          </div>
                          <span>
                            {m.roles
                              .split(",")
                              .map((r: string) => roleNames[r] || r)
                              .join("، ")}
                          </span>
                          {isArt(m) ? <Hearts n={m.hearts} /> : <span />}
                          <div className="rowactions">
                            {m.id !== u.id && (
                              <select
                                className="rolesel"
                                aria-label={"نقش و وضعیت " + m.name}
                                value=""
                                disabled={busy}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  if (v === "artist")
                                    setUser(m, "active", ["artist"]);
                                  else if (v === "both")
                                    setUser(m, "active", ["staff", "artist"]);
                                  else if (v === "admin") {
                                    if (
                                      confirm(
                                        "«" +
                                          m.name +
                                          "» به مدیر ارتقا داده شود؟",
                                      )
                                    )
                                      act({
                                        action: "user",
                                        id: m.id,
                                        status: "active",
                                        roles: ["admin", "staff"],
                                      });
                                  } else if (v === "suspend")
                                    setUser(m, "rejected", ["artist"]);
                                }}
                              >
                                <option value="">تغییر نقش…</option>
                                <option value="artist">آرتیست</option>
                                <option value="both">
                                  سفارش‌گذار و آرتیست
                                </option>
                                <option value="admin">مدیر</option>
                                <option value="suspend">تعلیق</option>
                              </select>
                            )}
                            {m.id !== u.id && (
                              <>
                                {isArt(m) && (
                                  <>
                                    <Button
                                      destructive
                                      disabled={busy || m.hearts <= 0}
                                      onClick={() => {
                                        if (
                                          confirm(
                                            "«" +
                                              m.name +
                                              "» شلاق بخورد؟ یک قلب از او کم می‌شود.",
                                          )
                                        )
                                          act({ action: "whip", id: m.id });
                                      }}
                                    >
                                      شلاق
                                    </Button>
                                    {m.hearts < 10 && (
                                      <Button
                                        variant="filled"
                                        disabled={busy}
                                        onClick={() =>
                                          act({
                                            action: "reset_hearts",
                                            id: m.id,
                                          })
                                        }
                                      >
                                        ریست قلب‌ها
                                      </Button>
                                    )}
                                  </>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </section>
                    <section className="panel spaced">
                      <div className="panelhead">
                        <h2>درخواست‌های دریافت پروژه</h2>
                      </div>
                      {data.requests
                        .filter((r: any) => r.status === "pending")
                        .map((r: any) => (
                          <div className="row" key={r.id}>
                            <span>
                              {r.user_name} — {r.title}
                            </span>
                            <Button
                              variant="filled"
                              disabled={busy}
                              onClick={() =>
                                act({ action: "assign", id: r.id })
                              }
                            >
                              تأیید و تخصیص
                            </Button>
                          </div>
                        ))}
                    </section>
                    <section className="panel spaced">
                      <div className="panelhead">
                        <h2>تاریخچه فعالیت‌ها</h2>
                      </div>
                      {data.audit.map((a: any) => (
                        <div className="row" key={a.id}>
                          <span>{a.name}</span>
                          <code>{a.action}</code>
                          <span>{a.detail}</span>
                          <small>{date(a.created)}</small>
                        </div>
                      ))}
                    </section>
                  </>
                )}
                {section === "ideas" && <IdeasPanel canManage={!!staff} />}
                {section === "hearts" && (
                  <section className="panel">
                    <div className="penaltybox">
                      <b>جریمه‌ی این سری</b>
                      {admin && penaltyDraft !== null ? (
                        <div className="penaltyedit">
                          <textarea
                            value={penaltyDraft}
                            maxLength={300}
                            onChange={(e) => setPenaltyDraft(e.target.value)}
                            placeholder="جریمه‌ی این سری را بنویسید"
                          />
                          <div className="ideabtns">
                            <Button
                              variant="filled"
                              disabled={busy}
                              onClick={async () => {
                                if (
                                  await act({
                                    action: "set_penalty",
                                    text: penaltyDraft,
                                  })
                                )
                                  setPenaltyDraft(null);
                              }}
                            >
                              ذخیره
                            </Button>
                            <Button
                              disabled={busy}
                              onClick={() => setPenaltyDraft(null)}
                            >
                              انصراف
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <p>
                            {data.penalty || "هنوز جریمه‌ای تعیین نشده است."}
                          </p>
                          {admin && (
                            <Button
                              onClick={() =>
                                setPenaltyDraft(data.penalty || "")
                              }
                            >
                              ویرایش جریمه
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                    {data.board.map((m: any) => (
                      <div className="row boardrow" key={m.id}>
                        <div>
                          <b>{m.name}</b>
                          {m.id === u.id && <small>شما</small>}
                        </div>
                        <Hearts n={m.hearts} />
                        <strong>
                          {num(m.hearts)} از {num(10)}
                        </strong>
                      </div>
                    ))}
                    {!data.board.length && (
                      <div className="empty">
                        <HeartIcon />
                        <p>هنوز آرتیست فعالی وجود ندارد.</p>
                      </div>
                    )}
                  </section>
                )}
                {section === "artist-invoices" && admin && (
                  <section className="panel">
                    <div className="panelhead">
                      <h2>فاکتور آرتیست‌ها</h2>
                      <span>مبالغ به دلار</span>
                      {activeArtists.length > 0 && (
                        <Button
                          disabled={busy}
                          onClick={() => {
                            const periods = activeArtists.map(
                              ({ id, count, total }: any) => ({
                                id,
                                count,
                                total,
                              }),
                            );
                            if (
                              confirm(
                                "همه دوره‌های غیرخالی آرتیست‌ها به مبلغ " +
                                  usd(
                                    periods.reduce(
                                      (s: number, i: any) => s + i.total,
                                      0,
                                    ),
                                  ) +
                                  " بسته شوند؟",
                              )
                            )
                              void act({
                                action: "artist_group_close",
                                periods,
                              });
                          }}
                        >
                          بستن گروهی و دانلود Excel
                        </Button>
                      )}
                      <Button
                        variant="filled"
                        icon={<Plus />}
                        onClick={() => start("artist_item_add")}
                      >
                        ثبت کار انجام‌شده
                      </Button>
                    </div>
                    {data.artistInvoices.map((i: any, index: number) => {
                      const items = data.artistItems.filter(
                        (x: any) => x.invoice_id === i.id,
                      );
                      return (
                        <div key={i.id}>
                          <div
                            className="row clickable"
                            onClick={() =>
                              setOpenInv(openInv === i.id ? "" : i.id)
                            }
                          >
                            <div>
                              <b>{i.artist_name}</b>
                              <small>
                                {date(i.created)} • {num(i.count)} کار •{" "}
                                {i.status === "open"
                                  ? "دوره جاری"
                                  : "بسته‌شده در " + date(i.closed)}
                              </small>
                            </div>
                            <strong dir="ltr">{usd(i.total)}</strong>
                            {i.status === "closed" && (
                              <div>
                                <InvoiceLink kind="artist" id={i.id} />
                                {i.batch_id &&
                                  index ===
                                    data.artistInvoices.findIndex(
                                      (v: any) => v.batch_id === i.batch_id,
                                    ) && (
                                    <InvoiceLink
                                      kind="group"
                                      id={i.batch_id}
                                      label="گزارش گروهی"
                                    />
                                  )}
                              </div>
                            )}
                            {i.status === "open" && i.count > 0 && (
                              <Button
                                disabled={busy}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (
                                    confirm(
                                      `فاکتور ${i.artist_name} به مبلغ ${usd(i.total)} بسته و بایگانی شود؟`,
                                    )
                                  )
                                    act({
                                      action: "artist_invoice_close",
                                      total: i.total,
                                      count: i.count,
                                      id: i.id,
                                    });
                                }}
                              >
                                بستن دوره
                              </Button>
                            )}
                          </div>
                          {openInv === i.id && (
                            <div className="invitems">
                              {items.map((x: any) => (
                                <div className="row sub" key={x.id}>
                                  <div>
                                    <b>{x.title}</b>
                                    <small>{date(x.created)}</small>
                                    {!x.automatic && x.project_title && (
                                      <small>پروژه: {x.project_title}</small>
                                    )}
                                  </div>
                                  <strong dir="ltr">{usd(x.amount)}</strong>
                                  {i.status === "open" && !x.automatic && (
                                    <Button
                                      destructive
                                      icon={<X />}
                                      disabled={busy}
                                      aria-label="حذف ردیف"
                                      onClick={() => {
                                        if (confirm("این ردیف حذف شود؟"))
                                          act({
                                            action: "artist_item_delete",
                                            id: x.id,
                                          });
                                      }}
                                    ></Button>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {!data.artistInvoices.length && (
                      <div className="empty">
                        <Receipt />
                        <p>
                          با «ثبت کار انجام‌شده»، فاکتور آرتیست ساخته می‌شود.
                        </p>
                      </div>
                    )}
                  </section>
                )}
                {section === "backup" && admin && <BackupPanel />}
                {section === "notifications" && (
                  <section className="panel">
                    {data.notifications.map((n: any) => (
                      <div className="row" key={n.id}>
                        <Bell size={18} />
                        <span>{n.message}</span>
                        <small>{date(n.created)}</small>
                        {!n.read && (
                          <Button
                            onClick={() => act({ action: "read", id: n.id })}
                          >
                            خوانده شد
                          </Button>
                        )}
                      </div>
                    ))}
                    {!data.notifications.length && (
                      <div className="empty">
                        <Bell />
                        <h3>همه چیز آرام است</h3>
                        <p>اعلان‌های مرتبط با شما اینجا نمایش داده می‌شوند.</p>
                      </div>
                    )}
                  </section>
                )}
                {section === "settings" && (
                  <section className="panel settings">
                    <h2>حساب کاربری</h2>
                    <div className="identity">
                      <span className="avatar">{u.name?.[0]}</span>
                      <div>
                        <b>{u.name}</b>
                        <small dir="ltr">{u.email}</small>
                      </div>
                    </div>
                    <p>ورود با ایمیل و رمز عبور</p>
                    <Button onClick={() => D(!dark)}>
                      {dark ? "فعال کردن حالت روشن" : "فعال کردن حالت تاریک"}
                    </Button>
                    <Button
                      icon={<LogOut />}
                      onClick={async () => {
                        await fetch("/api/auth/logout", { method: "POST" });
                        router.replace("/login");
                      }}
                    >
                      خروج از حساب
                    </Button>
                    <hr />
                    <h3>درباره این نسخه</h3>
                    <p>
                      نسخه {APP_VERSION}. فایل‌های JPG، PNG و PDF تا ۲۰ مگابایت
                      قابل بارگذاری هستند.
                    </p>
                  </section>
                )}
              </div>
            </>
          )}
          <footer>
            <span>VUNO — فضای کار تیم‌های خلاق</span>
            <span>با هم، از ایده تا اجرا.</span>
          </footer>
        </div>
      </main>
      <Modal
        open={!!modal}
        onOpenChange={(o: boolean) => {
          if (!o && !busy) M("");
        }}
        title={
          (
            {
              project: "ثبت پروژه جدید",
              employer: "ثبت کارفرما",
              library: "افزودن به کتابخانه",
              detail: selected?.title,
              deliver: "ارسال برای بررسی",
              revision: "درخواست اصلاح",
              add_admin: "افزودن مدیر جدید",
              artist_item_add: "ثبت کار انجام‌شده",
            } as any
          )[modal]
        }
      >
        {error && <p className="error">{error}</p>}
        {modal === "detail" ? (
          <div className="detail">
            <span className={`status ${selected.status}`}>
              {states[selected.status]}
            </span>
            <p>{selected.description}</p>
            <div className="detailmeta">
              <span>کارفرما: {selected.employer_name}</span>
              <span>دسته‌بندی: {categories[selected.category] || "—"}</span>
              <span>مهلت: {date(selected.deadline)}</span>
              <span>آرتیست: {selected.artist_name || "تخصیص نیافته"}</span>
              <span>
                مبلغ: <bdi>{usd(selected.amount)}</bdi>
              </span>
            </div>
            <h3>فایل‌های اصلی</h3>
            {data.files
              .filter((f: any) => f.project_id === selected.id)
              .map((f: any) => (
                <a className="file" href={`/api/files?id=${f.id}`} key={f.id}>
                  <Download size={17} />
                  {f.name}
                  <small>{num(Math.ceil(f.size / 1024))} KB</small>
                  <code title={f.hash}>SHA-256: {f.hash.slice(0, 12)}…</code>
                </a>
              ))}
            {(admin ||
              selected.artist_id === u.id ||
              selected.creator_id === u.id) && (
              <label className="upload">
                بارگذاری فایل اصلی (JPG / PNG / PDF، حداکثر ۲۰MB)
                <input
                  type="file"
                  disabled={busy}
                  accept="image/jpeg,image/png,application/pdf"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    B(true);
                    const body = new FormData();
                    body.set("file", f);
                    body.set("project", selected.id);
                    try {
                      const r = await fetch("/api/files", {
                        method: "POST",
                        body,
                      });
                      const v: any = await r.json();
                      if (!r.ok) throw Error(v.error);
                      await load();
                      N("فایل اصلی ذخیره شد");
                    } catch (e: any) {
                      E(e.message);
                    } finally {
                      B(false);
                    }
                  }}
                />
              </label>
            )}
            <div className="actions">
              {selected.status === "ready" && u.roles.includes("artist") && (
                <Button
                  variant="filled"
                  disabled={busy}
                  onClick={() => act({ action: "request", id: selected.id })}
                >
                  درخواست انجام پروژه
                </Button>
              )}
              {selected.artist_id === u.id &&
                ["working", "revision"].includes(selected.status) && (
                  <Button variant="filled" onClick={() => M("deliver")}>
                    ارسال برای بررسی
                  </Button>
                )}
              {admin && selected.status === "review" && (
                <>
                  <Button
                    variant="filled"
                    disabled={busy}
                    onClick={() => act({ action: "approve", id: selected.id })}
                  >
                    تأیید نهایی و ثبت فاکتور
                  </Button>
                  <Button onClick={() => M("revision")}>نیازمند اصلاح</Button>
                </>
              )}
            </div>
          </div>
        ) : (
          <form className="vf" onSubmit={submit}>
            {modal === "employer" && (
              <>
                <label>
                  نام شخص یا شرکت
                  <input name="name" required maxLength={150} />
                </label>
                <label>
                  شماره تماس
                  <input name="phone" dir="ltr" />
                </label>
                <label>
                  توضیحات
                  <textarea name="notes" />
                </label>
              </>
            )}
            {modal === "project" && (
              <>
                <fieldset
                  disabled={busy || !!createdProject}
                  className="project-fields"
                >
                  <label>
                    عنوان پروژه
                    <input name="title" required maxLength={200} />
                  </label>
                  <label>
                    کارفرما
                    <select name="employer_id" required>
                      <option value="">انتخاب کارفرما</option>
                      {data.employers.map((e: any) => (
                        <option key={e.id} value={e.id}>
                          {e.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    دسته‌بندی پروژه
                    <select name="category" required defaultValue="">
                      <option value="">انتخاب دسته‌بندی</option>
                      {Object.entries(categories).map(([k, v]: any) => (
                        <option value={k} key={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    شرح و دستورالعمل
                    <textarea name="description" required />
                  </label>
                  <div className="formgrid">
                    <label>
                      اولویت
                      <select name="priority" defaultValue="normal">
                        {Object.entries(priorities).map(([k, v]: any) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      مهلت تحویل (ورودی میلادی)
                      <input type="date" name="deadline" />
                    </label>
                  </div>
                </fieldset>
                <div className="project-photos">
                  <label className="upload">
                    افزودن عکس‌های پروژه (اختیاری)
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png"
                      disabled={busy}
                      onChange={pickPhotos}
                    />
                  </label>
                  <p className="photo-help">
                    JPG و PNG؛ هر عکس حداکثر ۲۰ مگابایت. فایل اصلی بدون کاهش
                    کیفیت ذخیره می‌شود.
                  </p>
                  <div className="photo-grid">
                    {photos.map((photo) => (
                      <div className="photo-item" key={photo.url}>
                        <img src={photo.url} alt={photo.file.name} />
                        <span title={photo.file.name}>{photo.file.name}</span>
                        <small>
                          {num(Math.ceil(photo.file.size / 1024))} KB{" "}
                          {photo.done ? " • ذخیره شد" : ""}
                        </small>
                        {!photo.done && (
                          <Button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              URL.revokeObjectURL(photo.url);
                              photoUrls.current = photoUrls.current.filter(
                                (url) => url !== photo.url,
                              );
                              setPhotos((prev) =>
                                prev.filter((p) => p.url !== photo.url),
                              );
                            }}
                          >
                            حذف عکس
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                  <p role="status" aria-live="polite">
                    {uploadProgress}
                  </p>
                </div>
              </>
            )}
            {modal === "artist_item_add" && (
              <>
                <label>
                  آرتیست
                  <select name="artist_id" required defaultValue="">
                    <option value="">انتخاب آرتیست</option>
                    {(data.users || [])
                      .filter(
                        (m: any) =>
                          m.status === "active" &&
                          m.roles.split(",").includes("artist"),
                      )
                      .map((m: any) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  شرح کار
                  <input name="title" required maxLength={200} />
                </label>
                <label>
                  مبلغ (دلار)
                  <input
                    name="price"
                    required
                    inputMode="decimal"
                    dir="ltr"
                    placeholder="مثلاً 250 یا 250.50"
                  />
                </label>
                <label>
                  پروژه‌ی مرتبط (اختیاری)
                  <select name="project_id" defaultValue="">
                    <option value="">بدون پروژه</option>
                    {(data.projects || [])
                      .filter(
                        (p: any) =>
                          p.status === "done" &&
                          !data.artistItems.some(
                            (x: any) => x.project_id === p.id,
                          ),
                      )
                      .map((p: any) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                          {p.artist_name ? " — " + p.artist_name : ""}
                        </option>
                      ))}
                  </select>
                </label>
              </>
            )}
            {modal === "add_admin" && (
              <>
                <label>
                  نام
                  <input name="name" required maxLength={100} />
                </label>
                <label>
                  ایمیل
                  <input name="email" type="email" dir="ltr" required />
                </label>
                <label>
                  رمز عبور اولیه (حداقل ۸ نویسه)
                  <input
                    name="password"
                    type="password"
                    dir="ltr"
                    required
                    minLength={8}
                    autoComplete="new-password"
                  />
                </label>
              </>
            )}
            {modal === "library" && (
              <>
                <label>
                  عنوان
                  <input name="title" required />
                </label>
                <label>
                  نوع
                  <select
                    name="kind"
                    defaultValue={section === "assets" ? "character" : "prompt"}
                  >
                    <option value="prompt">پرامپت تست‌شده</option>
                    <option value="character">کاراکتر</option>
                    <option value="clothing">لباس</option>
                  </select>
                </label>
                <label>
                  دسته‌بندی
                  <select name="category">
                    {["کفش", "کیف", "کلاه", "ساعت", "لباس", "کاراکتر"].map(
                      (c) => (
                        <option key={c}>{c}</option>
                      ),
                    )}
                  </select>
                </label>
                <label>
                  متن کامل پرامپت
                  <textarea name="prompt" dir="auto" required />
                </label>
              </>
            )}
            {["deliver", "revision"].includes(modal) && (
              <>
                <label>
                  توضیحات
                  <textarea name="note" required />
                </label>
                {modal === "deliver" && (
                  <label>
                    مبلغ نهایی (دلار)
                    <input
                      name="price"
                      required
                      inputMode="decimal"
                      dir="ltr"
                      placeholder="مثلاً 250 یا 250.50"
                    />
                  </label>
                )}
              </>
            )}
            <Button variant="filled" type="submit" disabled={busy}>
              {busy
                ? "در حال ذخیره…"
                : modal === "project" && createdProject
                  ? "تلاش دوباره و تکمیل"
                  : "ثبت و ذخیره"}
            </Button>
          </form>
        )}
      </Modal>
    </div>
  );
}
