import { createFileRoute, Link } from "@tanstack/react-router";
import { MessageCircle, Users, Hash, Smartphone } from "lucide-react";
import { LogoMark } from "@/components/discore/Logo";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Discore — общение с друзьями" },
      {
        name: "description",
        content:
          "Discore — место для общения: личные сообщения, групповые чаты и серверы с каналами. Работает в браузере и ставится на телефон.",
      },
      { property: "og:title", content: "Discore — общение с друзьями" },
      {
        property: "og:description",
        content: "Личные сообщения, групповые чаты и серверы с каналами.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

const FEATURES = [
  { icon: MessageCircle, title: "Переписка", text: "Личные и групповые чаты с ответами и реакциями." },
  { icon: Users, title: "Друзья", text: "Добавляйте людей по имени пользователя." },
  { icon: Hash, title: "Серверы", text: "Каналы, роли и приглашения по ссылке." },
  { icon: Smartphone, title: "На любом устройстве", text: "В браузере, на телефоне и компьютере." },
];

function Index() {
  return (
    <main className="min-h-dvh bg-rail text-foreground">
      <div className="mx-auto flex min-h-dvh max-w-3xl flex-col px-6 py-10">
        <header className="flex items-center gap-3">
          <LogoMark className="size-10" />
          <span className="text-xl font-bold tracking-tight">Discore</span>
        </header>

        <section className="flex flex-1 flex-col justify-center py-14">
          <h1 className="text-4xl leading-tight font-extrabold tracking-tight text-balance sm:text-5xl">
            Место, где ваши друзья всегда рядом
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted-foreground">
            Переписывайтесь, собирайте группы и создавайте серверы с каналами. Всё синхронизируется
            между устройствами.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/auth"
              className="inline-flex h-12 items-center justify-center rounded-xl bg-primary px-6 font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Войти или создать аккаунт
            </Link>
            <Link
              to="/app"
              className="inline-flex h-12 items-center justify-center rounded-xl bg-secondary px-6 font-semibold text-secondary-foreground transition-colors hover:bg-accent"
            >
              Открыть Discore
            </Link>
          </div>

          <ul className="mt-14 grid gap-3 sm:grid-cols-2">
            {FEATURES.map((f) => (
              <li key={f.title} className="flex gap-4 rounded-2xl bg-panel p-5">
                <f.icon className="mt-0.5 size-6 shrink-0 text-primary" />
                <div className="min-w-0">
                  <h2 className="font-semibold">{f.title}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
