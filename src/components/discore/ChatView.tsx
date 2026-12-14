import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { format } from "date-fns";
import { CornerUpLeft, MoreHorizontal, SendHorizontal, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { fetchMessages, keys, useTableRealtime, type Message, type Target } from "@/lib/data";
import { useUserId } from "@/hooks/use-user";
import { errorText } from "@/lib/errors";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UserAvatar } from "./UserAvatar";

const EMOJI = ["👍", "❤️", "😂", "😮", "😢", "🔥"];
const PAGE = 100;
const URL_RE = /(https?:\/\/[^\s]+)/g;

function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(URL_RE).map((part, i) =>
        i % 2 === 1 ? (
          <a
            key={i}
            href={part}
            target="_blank"
            rel="noreferrer noopener"
            className="text-primary underline-offset-2 hover:underline"
          >
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </>
  );
}

export function ChatView({
  target,
  header,
  placeholder,
}: {
  target: Target;
  header: ReactNode;
  placeholder: string;
}) {
  const me = useUserId();
  const queryClient = useQueryClient();
  const [limit, setLimit] = useState(PAGE);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const column = target.kind === "chat" ? "chat_id" : "channel_id";
  const baseKey = keys.messages(target);
  const { data: messages = [], isLoading } = useQuery({
    queryKey: [...baseKey, limit],
    queryFn: () => fetchMessages(target, limit),
    placeholderData: keepPreviousData,
  });
  useTableRealtime("messages", `${column}=eq.${target.id}`, [baseKey]);

  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);
  const lastId = messages[messages.length - 1]?.id;

  useEffect(() => {
    setLimit(PAGE);
    setReplyTo(null);
    setEditing(null);
    setText("");
  }, [target.kind, target.id]);

  useEffect(() => {
    if (!lastId) return;
    bottomRef.current?.scrollIntoView({ block: "end" });
    if (target.kind === "chat") {
      void supabase
        .from("group_members")
        .update({ last_read_at: new Date().toISOString() })
        .eq("chat_id", target.id)
        .eq("user_id", me)
        .then(() => queryClient.invalidateQueries({ queryKey: keys.chats }));
    }
  }, [lastId, target.kind, target.id, me, queryClient]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: baseKey });

  const submit = async () => {
    const content = text.trim();
    if (!content || sending) return;
    setSending(true);
    const result = editing
      ? await supabase
          .from("messages")
          .update({ content, edited_at: new Date().toISOString() })
          .eq("id", editing.id)
      : await supabase.from("messages").insert({
          ...(target.kind === "chat" ? { chat_id: target.id } : { channel_id: target.id }),
          author_id: me,
          content,
          reply_to_id: replyTo?.id ?? null,
        });
    setSending(false);
    if (result.error) return void toast.error(errorText(result.error));
    setText("");
    setReplyTo(null);
    setEditing(null);
    await refresh();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void submit();
    }
    if (e.key === "Escape") {
      setReplyTo(null);
      if (editing) {
        setEditing(null);
        setText("");
      }
    }
  };

  const remove = async (m: Message) => {
    const { error } = await supabase
      .from("messages")
      .update({ deleted_at: new Date().toISOString(), content: "" })
      .eq("id", m.id);
    if (error) return void toast.error(errorText(error));
    await refresh();
  };

  const react = async (m: Message, emoji: string) => {
    const mine = m.reactions.some((r) => r.emoji === emoji && r.user_id === me);
    const { error } = mine
      ? await supabase
          .from("message_reactions")
          .delete()
          .eq("message_id", m.id)
          .eq("user_id", me)
          .eq("emoji", emoji)
      : await supabase.from("message_reactions").insert({ message_id: m.id, user_id: me, emoji });
    if (error) return void toast.error(errorText(error));
    await refresh();
  };

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
      {header}

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4" data-testid="message-list">
        {messages.length >= limit && (
          <div className="mb-3 flex justify-center">
            <button
              className="rounded-full bg-elevated px-4 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
              onClick={() => setLimit((l) => l + PAGE)}
            >
              Показать более ранние сообщения
            </button>
          </div>
        )}
        {!isLoading && messages.length === 0 && (
          <p className="py-16 text-center text-muted-foreground">
            Здесь пока пусто. Напишите первое сообщение.
          </p>
        )}
        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const compact =
            !!prev &&
            prev.author_id === m.author_id &&
            !m.reply_to_id &&
            new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 5 * 60_000;
          const reply = m.reply_to_id ? byId.get(m.reply_to_id) : undefined;
          const deleted = m.deleted_at !== null;
          const grouped = new Map<string, { count: number; mine: boolean }>();
          for (const r of m.reactions) {
            const g = grouped.get(r.emoji) ?? { count: 0, mine: false };
            grouped.set(r.emoji, { count: g.count + 1, mine: g.mine || r.user_id === me });
          }
          return (
            <article
              key={m.id}
              className={cn(
                "group grid grid-cols-[40px_minmax(0,1fr)_auto] gap-x-3 rounded-lg px-1 hover:bg-panel/60",
                compact ? "py-0.5" : "mt-3 py-1",
              )}
            >
              <div className="pt-0.5">
                {!compact && <UserAvatar profile={m.author} size={40} />}
              </div>
              <div className="min-w-0">
                {m.reply_to_id && (
                  <p className="mb-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                    <CornerUpLeft className="size-3.5 shrink-0" />
                    <span className="truncate">
                      {reply
                        ? `${reply.author.display_name}: ${reply.deleted_at ? "сообщение удалено" : reply.content}`
                        : "Ответ на более раннее сообщение"}
                    </span>
                  </p>
                )}
                {!compact && (
                  <p className="flex min-w-0 items-baseline gap-2">
                    <span className="truncate font-semibold">{m.author.display_name}</span>
                    <time
                      className="shrink-0 text-xs text-muted-foreground"
                      dateTime={m.created_at}
                    >
                      {format(new Date(m.created_at), "dd.MM.yyyy HH:mm")}
                    </time>
                  </p>
                )}
                {deleted ? (
                  <p className="text-sm text-muted-foreground italic">Сообщение удалено</p>
                ) : (
                  <p className="text-[15px] leading-relaxed break-words whitespace-pre-wrap">
                    <Rich text={m.content} />
                    {m.edited_at && (
                      <span className="ml-1.5 text-xs text-muted-foreground">(изменено)</span>
                    )}
                  </p>
                )}
                {grouped.size > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {[...grouped].map(([emoji, g]) => (
                      <button
                        key={emoji}
                        onClick={() => react(m, emoji)}
                        aria-label={`Реакция ${emoji}, ${g.count}`}
                        className={cn(
                          "flex items-center gap-1 rounded-full border px-2 py-0.5 text-sm",
                          g.mine
                            ? "border-primary bg-primary/20"
                            : "border-transparent bg-elevated hover:bg-accent",
                        )}
                      >
                        <span>{emoji}</span>
                        <span className="text-xs font-semibold">{g.count}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {!deleted && (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    aria-label="Действия с сообщением"
                    className="flex size-8 items-center justify-center self-start rounded-full text-muted-foreground hover:bg-elevated hover:text-foreground"
                  >
                    <MoreHorizontal className="size-5" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-52">
                    <div className="flex justify-between px-1 py-1">
                      {EMOJI.map((e) => (
                        <DropdownMenuItem
                          key={e}
                          className="justify-center px-2 text-lg"
                          aria-label={`Поставить ${e}`}
                          onSelect={() => react(m, e)}
                        >
                          {e}
                        </DropdownMenuItem>
                      ))}
                    </div>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={() => {
                        setEditing(null);
                        setReplyTo(m);
                        inputRef.current?.focus();
                      }}
                    >
                      Ответить
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() =>
                        navigator.clipboard.writeText(m.content).then(
                          () => toast.success("Скопировано"),
                          () => toast.error("Не удалось скопировать"),
                        )
                      }
                    >
                      Копировать текст
                    </DropdownMenuItem>
                    {m.author_id === me && (
                      <>
                        <DropdownMenuItem
                          onSelect={() => {
                            setReplyTo(null);
                            setEditing(m);
                            setText(m.content);
                            inputRef.current?.focus();
                          }}
                        >
                          Изменить
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-destructive focus:text-destructive"
                          onSelect={() => remove(m)}
                        >
                          Удалить
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </article>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <div className="shrink-0 px-3 pb-3">
        {(replyTo || editing) && (
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-t-2xl bg-panel px-4 py-2 text-sm">
            <span className="truncate text-muted-foreground">
              {editing ? "Изменение сообщения" : `Ответ для ${replyTo?.author.display_name ?? ""}`}
            </span>
            <button
              aria-label="Отменить"
              className="flex size-7 items-center justify-center rounded-full hover:bg-elevated"
              onClick={() => {
                setReplyTo(null);
                if (editing) setText("");
                setEditing(null);
              }}
            >
              <X className="size-4" />
            </button>
          </div>
        )}
        <div
          className={cn(
            "grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 bg-elevated px-4 py-2",
            replyTo || editing ? "rounded-b-2xl" : "rounded-2xl",
          )}
        >
          <textarea
            ref={inputRef}
            rows={1}
            value={text}
            maxLength={4000}
            aria-label="Сообщение"
            placeholder={placeholder}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            className="max-h-40 min-h-9 resize-none bg-transparent py-1.5 text-[15px] outline-hidden placeholder:text-muted-foreground [field-sizing:content]"
          />
          <button
            aria-label="Отправить"
            disabled={!text.trim() || sending}
            onClick={() => void submit()}
            className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity disabled:opacity-40"
          >
            <SendHorizontal className="size-4.5" />
          </button>
        </div>
      </div>
    </section>
  );
}

export function ChatHeader({
  back,
  icon,
  title,
  subtitle,
  actions,
}: {
  back: ReactNode;
  icon?: ReactNode;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="grid h-14 shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b border-border px-2">
      <div className="flex items-center gap-1">
        {back}
        {icon}
      </div>
      <div className="min-w-0">
        <h1 className="truncate font-bold">{title}</h1>
        {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
      </div>
      <div className="flex items-center gap-1">{actions}</div>
    </header>
  );
}

export const backBtn =
  "flex size-10 items-center justify-center rounded-full hover:bg-elevated md:hidden";
export const headerBtn =
  "flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-elevated hover:text-foreground";
