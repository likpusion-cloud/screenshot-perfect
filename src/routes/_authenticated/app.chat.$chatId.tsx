import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Phone, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { CallStage } from "@/components/discore/CallStage";
import { useVoice, useVoiceSessions, type Room } from "@/components/discore/voice";
import { HomeSidebar } from "@/components/discore/HomeSidebar";
import { backBtn, ChatHeader, ChatView, headerBtn } from "@/components/discore/ChatView";
import { UserAvatar } from "@/components/discore/UserAvatar";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { chatTitle, keys, useChats, useFriends, type Chat } from "@/lib/data";
import { errorText } from "@/lib/errors";
import { PRESENCE_LABEL, presenceOf } from "@/lib/presence";

export const Route = createFileRoute("/_authenticated/app/chat/$chatId")({
  head: () => ({
    meta: [
      { title: "Переписка — Discore" },
      { name: "description", content: "Личная переписка в Discore." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Переписка — Discore" },
      { property: "og:description", content: "Личная переписка в Discore." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ChatPage,
});

function ChatPage() {
  const { chatId } = Route.useParams();
  const { userId } = Route.useRouteContext();
  const { data: chats, isLoading } = useChats();
  const chat = chats?.find((c) => c.id === chatId);
  const back = (
    <Link to="/app" aria-label="Назад" className={backBtn}>
      <ArrowLeft className="size-5" />
    </Link>
  );

  return (
    <>
      <HomeSidebar className="hidden w-72 md:flex" />
      {chat ? (
        <ChatWithCall chat={chat} me={userId} back={back} />
      ) : (
        <section className="flex min-w-0 flex-1 flex-col bg-background">
          <ChatHeader back={back} title={isLoading ? "Загрузка…" : "Чат не найден"} />
          {!isLoading && (
            <p className="p-8 text-center text-muted-foreground">
              Этого чата нет или у вас нет к нему доступа.
            </p>
          )}
        </section>
      )}
    </>
  );
}

function ChatWithCall({ chat, me, back }: { chat: Chat; me: string; back: React.ReactNode }) {
  const v = useVoice();
  const { data: sessions = [] } = useVoiceSessions();
  const room: Room = { kind: "chat", id: chat.id, title: chatTitle(chat, me) };
  const mine = v.status !== "idle" && v.room?.kind === "chat" && v.room.id === chat.id;
  const active =
    mine ||
    sessions.some((s) => s.chat_id === chat.id) ||
    (v.error !== null && v.status === "idle");
  return (
    <div className="flex min-w-0 flex-1 flex-col bg-background">
      <Header chat={chat} me={me} back={back} onCall={() => void v.join(room)} inCall={mine} />
      {active && (
        <CallStage
          room={room}
          className={
            mine ? "h-[55%] shrink-0 border-b border-border" : "shrink-0 border-b border-border"
          }
        />
      )}
      <ChatView
        target={{ kind: "chat", id: chat.id }}
        placeholder={`Написать: ${room.title}`}
        header={null}
      />
    </div>
  );
}

function Header({
  chat,
  me,
  back,
  onCall,
  inCall,
}: {
  chat: Chat;
  me: string;
  back: React.ReactNode;
  onCall: () => void;
  inCall: boolean;
}) {
  const other = chat.members.find((m) => m.user_id !== me);
  const call = !inCall && (
    <button className={headerBtn} aria-label="Позвонить" onClick={onCall}>
      <Phone className="size-5" />
    </button>
  );
  if (chat.is_direct && other) {
    return (
      <ChatHeader
        back={back}
        icon={<UserAvatar profile={other.profile} size={32} showStatus />}
        title={other.profile.display_name}
        subtitle={other.profile.custom_status || PRESENCE_LABEL[presenceOf(other.profile)]}
        actions={call}
      />
    );
  }
  return (
    <ChatHeader
      back={back}
      title={chatTitle(chat, me)}
      subtitle={`${chat.members.length} участн.`}
      actions={
        <>
          {call}
          <GroupSheet chat={chat} me={me} />
        </>
      }
    />
  );
}

function GroupSheet({ chat, me }: { chat: Chat; me: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: friends = [] } = useFriends(me);
  const candidates = friends.filter((f) => !chat.members.some((m) => m.user_id === f.id));

  const add = async (userId: string) => {
    const { error } = await supabase.rpc("add_group_member", {
      p_chat_id: chat.id,
      p_user_id: userId,
    });
    if (error) return void toast.error(errorText(error));
    await queryClient.invalidateQueries({ queryKey: keys.chats });
  };
  const leave = async () => {
    const { error } = await supabase.rpc("leave_group", { p_chat_id: chat.id });
    if (error) return void toast.error(errorText(error));
    await queryClient.invalidateQueries({ queryKey: keys.chats });
    void navigate({ to: "/app" });
  };

  return (
    <Sheet>
      <SheetTrigger className={headerBtn} aria-label="Участники группы">
        <Users className="size-5" />
      </SheetTrigger>
      <SheetContent className="flex flex-col gap-4 overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Участники</SheetTitle>
          <SheetDescription>В группе {chat.members.length} из 10 человек.</SheetDescription>
        </SheetHeader>
        <ul className="space-y-1 px-4">
          {chat.members.map((m) => (
            <li key={m.user_id} className="flex items-center gap-3 py-1.5">
              <UserAvatar profile={m.profile} size={36} showStatus />
              <span className="min-w-0 truncate">{m.profile.display_name}</span>
            </li>
          ))}
        </ul>
        {candidates.length > 0 && (
          <div className="px-4">
            <h3 className="mb-2 text-sm font-semibold text-muted-foreground">Добавить друга</h3>
            <ul className="space-y-1">
              {candidates.map((f) => (
                <li
                  key={f.id}
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-1.5"
                >
                  <UserAvatar profile={f} size={36} />
                  <span className="truncate">{f.display_name}</span>
                  <Button size="sm" variant="secondary" onClick={() => add(f.id)}>
                    Добавить
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-auto p-4">
          <Button variant="destructive" className="w-full" onClick={leave}>
            Покинуть группу
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
