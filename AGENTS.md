<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Discore architecture
- Privileged multi-row actions (friend accept, open DM, create group/server, join by invite, kick, roles) go through SECURITY DEFINER database functions called with `supabase.rpc`; tables expose only the narrow RLS policies. Why: avoids RLS recursion and keeps permission rules in one place.
- DMs and group chats share `group_chats`/`group_members`; chat and channel messages share one `messages` table (`chat_id` xor `channel_id`). Why: one ChatView and one realtime path for both.
- Messages are soft-deleted (`deleted_at`), and reaction changes bump `messages.updated_at`. Why: realtime DELETE events cannot be filtered, so every change must arrive as INSERT/UPDATE on `messages`.
- Signed-in screens live under `src/routes/_authenticated/` and read data in the browser with React Query hooks from `src/lib/data.ts`; realtime goes through `useTableRealtime`. Why: the session is browser-only.
- Feature UI lives in `src/components/discore/`; all user-facing text is Russian; fonts are bundled locally (no remote font CDNs). Why: must work from Russia without VPN.
- Voice/video: Agora only, tokens minted server-side; never LiveKit.
