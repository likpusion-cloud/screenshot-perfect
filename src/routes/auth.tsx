import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { MailCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LogoMark } from "@/components/discore/Logo";
import { errorText } from "@/lib/errors";
import { USERNAME_RE } from "@/lib/username";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Вход — Discore" },
      { name: "description", content: "Войдите в Discore или создайте новый аккаунт." },
      { property: "og:title", content: "Вход — Discore" },
      { property: "og:description", content: "Войдите в Discore или создайте новый аккаунт." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

type Mode = "login" | "register" | "forgot";
const AFTER_LOGIN_INVITE = "discore:invite-after-login";

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("login");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");

  const enterApp = () => {
    const code = sessionStorage.getItem(AFTER_LOGIN_INVITE);
    if (code) {
      sessionStorage.removeItem(AFTER_LOGIN_INVITE);
      void navigate({ to: "/invite/$code", params: { code }, replace: true });
    } else {
      void navigate({ to: "/app", replace: true });
    }
  };

  useEffect(() => {
    // Already signed in (or just arrived from the confirmation link): go straight to the app.
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) enterApp();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        enterApp();
      } else if (mode === "register") {
        const name = username.trim().toLowerCase();
        if (!USERNAME_RE.test(name)) throw new Error("profiles_username_format");
        if (password.length < 8) throw new Error("Пароль должен быть не короче 8 символов");
        const free = await supabase.rpc("username_available", { p_username: name });
        if (free.error) throw free.error;
        if (!free.data) throw new Error("profiles_username_key");
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth`,
            data: { username: name, display_name: displayName.trim() || name },
          },
        });
        if (error) throw error;
        if (data.session) enterApp();
        else setNotice(`Мы отправили письмо на ${email.trim()}. Откройте ссылку в нём, чтобы подтвердить почту и войти.`);
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setNotice(`Если аккаунт с почтой ${email.trim()} существует, мы отправили на неё ссылку для смены пароля.`);
      }
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (m: Mode) => {
    setMode(m);
    setNotice(null);
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-rail px-4 py-10 text-foreground">
      <div className="w-full max-w-md rounded-3xl bg-panel p-7 shadow-xl sm:p-9">
        <div className="mb-7 flex flex-col items-center text-center">
          <LogoMark className="size-14" />
          <h1 className="mt-4 text-2xl font-bold tracking-tight">
            {mode === "login" ? "С возвращением!" : mode === "register" ? "Создать аккаунт" : "Восстановление пароля"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {mode === "login"
              ? "Войдите, чтобы продолжить общение"
              : mode === "register"
                ? "Пара шагов — и вы в Discore"
                : "Укажите почту, и мы пришлём ссылку"}
          </p>
        </div>

        {notice ? (
          <div className="flex flex-col items-center gap-4 text-center">
            <MailCheck className="size-10 text-primary" />
            <p className="text-sm text-muted-foreground">{notice}</p>
            <Button variant="secondary" className="w-full" onClick={() => switchMode("login")}>
              Ко входу
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Электронная почта</Label>
              <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            {mode === "register" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="display">Отображаемое имя</Label>
                  <Input id="display" maxLength={40} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="username">Имя пользователя</Label>
                  <Input
                    id="username"
                    required
                    autoCapitalize="none"
                    autoComplete="username"
                    maxLength={24}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    По нему вас смогут найти друзья. Латиница, цифры, точка и подчёркивание.
                  </p>
                </div>
              </>
            )}
            {mode !== "forgot" && (
              <div className="space-y-2">
                <Label htmlFor="password">Пароль</Label>
                <Input
                  id="password"
                  type="password"
                  required
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            )}
            <Button type="submit" className="h-11 w-full text-base" disabled={busy}>
              {mode === "login" ? "Войти" : mode === "register" ? "Зарегистрироваться" : "Отправить ссылку"}
            </Button>

            <div className="flex flex-col gap-2 pt-1 text-center text-sm">
              {mode === "login" && (
                <button type="button" className="text-primary hover:underline" onClick={() => switchMode("forgot")}>
                  Забыли пароль?
                </button>
              )}
              <button
                type="button"
                className="text-muted-foreground hover:text-foreground"
                onClick={() => switchMode(mode === "login" ? "register" : "login")}
              >
                {mode === "login" ? "Нет аккаунта? Зарегистрироваться" : "Уже есть аккаунт? Войти"}
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
