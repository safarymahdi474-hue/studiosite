"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "../../components/vuno-ui";
export default function LoginForm({ firstUser }: { firstUser: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">(
    firstUser ? "register" : "login",
  );
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget);
    try {
      const r = await fetch("/api/auth/" + mode, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(f)),
      });
      const d: any = await r.json();
      if (!r.ok) throw Error(d.error);
      router.replace("/");
    } catch (err: any) {
      setError(err.message || "خطا در ارتباط با سرور.");
      setBusy(false);
    }
  }
  return (
    <main className="auth-wrap">
      <form className="auth-card" onSubmit={submit}>
        <div className="authlogo">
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
        </div>
        <h1>{mode === "register" ? "ساخت حساب" : "ورود به فضای کار"}</h1>
        <p className="auth-note">
          {mode === "register"
            ? firstUser
              ? "اولین حساب ساخته‌شده، مدیر سامانه می‌شود."
              : "حساب جدید پس از تأیید مدیر فعال می‌شود."
            : "از ایمیل و رمز عبور حساب VUNO استفاده کنید."}
        </p>
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        {mode === "register" && (
          <label>
            نام
            <input name="name" required maxLength={100} autoComplete="name" />
          </label>
        )}
        <label>
          ایمیل
          <input
            name="email"
            type="email"
            dir="ltr"
            required
            autoComplete="email"
          />
        </label>
        <label>
          رمز عبور
          <input
            name="password"
            type={visible ? "text" : "password"}
            dir="ltr"
            required
            minLength={mode === "register" ? 8 : 1}
            autoComplete={
              mode === "register" ? "new-password" : "current-password"
            }
          />
        </label>
        <div className="password-tools">
          <button
            type="button"
            aria-pressed={visible}
            onClick={() => setVisible(!visible)}
          >
            {visible ? "پنهان کردن رمز" : "نمایش رمز"}
          </button>
          {mode === "register" && <small>حداقل ۸ نویسه</small>}
        </div>
        <Button variant="filled" type="submit" disabled={busy}>
          {mode === "register" ? "ساخت حساب" : "ورود"}
        </Button>
        {!firstUser && (
          <button
            type="button"
            className="auth-switch"
            onClick={() => {
              setVisible(false);
              setMode(mode === "login" ? "register" : "login");
              setError("");
            }}
          >
            {mode === "login" ? "حساب ندارید؟ ثبت‌نام" : "حساب دارید؟ ورود"}
          </button>
        )}
      </form>
    </main>
  );
}
