"use client";
import { uniqueRows } from "../lib/unique";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, X, ExternalLink, Plus, Check } from "lucide-react";
import { Button, SegmentedControl } from "../components/vuno-ui";

const fa = (n: any) => Number(n || 0).toLocaleString("fa-IR");
const day = (v: any) => (v ? new Date(v).toLocaleDateString("fa-IR") : "—");
const CATS: [string, string][] = [
  ["bag", "کیف"],
  ["shoe", "کفش"],
  ["hat", "کلاه"],
  ["watch", "ساعت"],
];
const SORTS: [string, string][] = [
  ["new", "جدیدترین اضافه‌شده"],
  ["used", "استفاده‌شده"],
  ["unused", "استفاده‌نشده"],
];

export default function IdeasPanel({ canManage }: { canManage: boolean }) {
  const router = useRouter();
  const [ideas, setIdeas] = useState<any[]>([]),
    [bot, setBot] = useState<any>(null),
    [sort, setSort] = useState("new"),
    [cat, setCat] = useState("all");
  const [loaded, setLoaded] = useState(false),
    [busy, setBusy] = useState(false),
    [adding, setAdding] = useState(false);
  const [error, setError] = useState(""),
    [info, setInfo] = useState("");

  async function load() {
    try {
      const r = await fetch("/api/ideas");
      if (r.status === 401) {
        router.replace("/login");
        return;
      }
      const d: any = await r.json();
      if (!r.ok) throw Error(d.error);
      setIdeas(uniqueRows(d.ideas));
      setBot(d.bot);
      setLoaded(true);
    } catch (e: any) {
      setError(e.message || "خطا در دریافت اطلاعات.");
      setLoaded(true);
    }
  }
  useEffect(() => {
    load();
  }, []);

  async function post(body: any) {
    const r = await fetch("/api/ideas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const d: any = await r.json();
    if (!r.ok) throw Error(d.error);
    return d;
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setInfo("");
    try {
      await fn();
      await load();
    } catch (e: any) {
      setError(e.message || "خطا در انجام عملیات.");
    } finally {
      setBusy(false);
    }
  }
  const download = (i: any) =>
    run(async () => {
      await post({ action: "use", id: i.id });
      const a = document.createElement("a");
      a.href = "/api/ideas/image?id=" + encodeURIComponent(i.id) + "&dl=1";
      a.download = "";
      document.body.appendChild(a);
      a.click();
      a.remove();
    });
  const hide = (i: any) => {
    if (confirm("این ایده حذف شود؟ دیگر هرگز نمایش داده نمی‌شود."))
      run(async () => {
        await post({ action: "hide", id: i.id });
      });
  };
  const add = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    run(async () => {
      const r = await fetch("/api/ideas", { method: "POST", body: fd });
      const d: any = await r.json();
      if (!r.ok) throw Error(d.error);
      form.reset();
      setAdding(false);
      setInfo("ایده اضافه شد.");
    });
  };

  const used = (i: any) => (i.status === "used" ? 1 : 0);
  const sorted = ideas
    .filter((i) => cat === "all" || i.category === cat)
    .sort((a, b) =>
      sort === "new"
        ? b.created_at - a.created_at
        : sort === "used"
          ? used(b) - used(a) ||
            (b.used_at || 0) - (a.used_at || 0) ||
            b.created_at - a.created_at
          : used(a) - used(b) || b.created_at - a.created_at,
    );

  return (
    <>
      <div className="segrow">
        <SegmentedControl
          aria-label="دسته"
          items={[
            { value: "all", label: "همه" },
            ...CATS.map(([k, l]) => ({ value: k, label: l })),
          ]}
          value={cat}
          onValueChange={setCat}
        />
      </div>
      <div className="segrow">
        <span className="muted">ترتیب‌بندی:</span>
        <SegmentedControl
          aria-label="ترتیب‌بندی"
          items={SORTS.map(([k, l]) => ({ value: k, label: l }))}
          value={sort}
          onValueChange={setSort}
        />
        {canManage && (
          <Button
            variant="filled"
            icon={<Plus />}
            disabled={busy}
            onClick={() => setAdding(!adding)}
            className="addbtn"
          >
            افزودن لینک پینترست
          </Button>
        )}
      </div>
      {canManage && bot?.pinterest && (
        <div className="ideanote">
          آخرین اجرای ربات پینترست: {day(bot.pinterest.at)} —{" "}
          {fa(bot.pinterest.checked)} پین بررسی شد، {fa(bot.pinterest.sent)}{" "}
          مورد اضافه شد
          {bot.pinterest.blocked ? " (پینترست دسترسی را مسدود کرد)" : ""}
          {bot.pinterest.error ? " (خطا: " + bot.pinterest.error + ")" : ""}
          {bot.pinterest.checked > 0 && !bot.pinterest.statsFound
            ? " — آمار پین‌ها خوانده نشد"
            : ""}
        </div>
      )}
      {error && <div className="error">{error}</div>}
      {info && <div className="ideanote">{info}</div>}
      {adding && (
        <form className="panel ideaform" onSubmit={add}>
          <label>
            لینک پست پینترست
            <input
              name="url"
              type="url"
              dir="ltr"
              required
              placeholder="https://www.pinterest.com/pin/..."
            />
          </label>
          <label>
            دسته
            <select name="category" required defaultValue="">
              <option value="">انتخاب کنید</option>
              {CATS.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label>
            عنوان یا یادداشت (اختیاری)
            <input name="title" maxLength={200} />
          </label>
          <label>
            عکس با کیفیت (JPG، PNG یا WebP، حداکثر ۱۰ مگابایت)
            <input
              name="file"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              required
            />
          </label>
          <Button variant="filled" type="submit" disabled={busy}>
            ذخیره
          </Button>
        </form>
      )}
      {loaded && !sorted.length && (
        <div className="panel empty">
          <b>هنوز ایده‌ای وجود ندارد</b>
          <span>
            {canManage
              ? "ربات پینترست ایده‌ها را خودکار اضافه می‌کند؛ یا از «افزودن لینک پینترست» استفاده کنید."
              : "به‌زودی ایده‌های جدید اضافه می‌شود."}
          </span>
        </div>
      )}
      <div className="ideas">
        {sorted.map((i) => (
          <div
            className={"panel idea" + (i.status === "used" ? " used" : "")}
            key={i.id}
          >
            <a
              href={"/api/ideas/image?id=" + encodeURIComponent(i.id)}
              target="_blank"
              rel="noopener noreferrer"
              title="باز کردن در اندازه‌ی اصلی"
            >
              <img
                src={
                  "/api/ideas/image?id=" + encodeURIComponent(i.id) + "&w=640"
                }
                srcSet={[320, 640, 960]
                  .map(
                    (w) =>
                      "/api/ideas/image?id=" +
                      encodeURIComponent(i.id) +
                      "&w=" +
                      w +
                      " " +
                      w +
                      "w",
                  )
                  .join(", ")}
                sizes="(max-width:700px) 92vw, 290px"
                loading="lazy"
                decoding="async"
                alt={i.title || "ایده تبلیغاتی"}
              />
            </a>
            <div className="ideabody">
              {i.title && <b dir="auto">{i.title}</b>}
              <small>
                {(CATS.find((c) => c[0] === i.category) || ["", ""])[1]
                  ? (CATS.find((c) => c[0] === i.category) as string[])[1] +
                    " · "
                  : ""}
                {i.source === "pinterest"
                  ? "ذخیره " +
                    fa(i.saves) +
                    " · واکنش " +
                    fa(i.likes) +
                    " · نظر " +
                    fa(i.comments)
                  : "افزوده‌شده دستی"}{" "}
                · {day(i.created_at)}
              </small>
              <a
                href={i.post_url}
                target="_blank"
                rel="noopener noreferrer"
                className="ideaLink"
              >
                <ExternalLink size={14} /> مشاهده پست
              </a>
              {i.status === "used" && (
                <span className="usedtag">
                  <Check size={13} /> استفاده‌شده توسط {i.used_by_name || "—"} ·{" "}
                  {day(i.used_at)}
                </span>
              )}
              <div className="ideabtns">
                <Button
                  variant="filled"
                  icon={<Download />}
                  disabled={busy}
                  onClick={() => download(i)}
                >
                  دانلود
                </Button>
                {canManage && (
                  <Button
                    destructive
                    icon={<X />}
                    disabled={busy}
                    onClick={() => hide(i)}
                  >
                    حذف
                  </Button>
                )}
                {canManage && i.status === "used" && (
                  <Button
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await post({ action: "unuse", id: i.id });
                      })
                    }
                  >
                    لغو علامت
                  </Button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
