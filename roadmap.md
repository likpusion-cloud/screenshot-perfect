# Discore roadmap

## Done
- [x] Stage 1: sign-up/sign-in, profiles, friends, DMs, group chats, servers, text/voice channel creation, invites, realtime messages, replies, reactions, edit/delete, installable app (manifest). Verified 2026-12-14 with two test accounts (testa_*/testb_*); email confirmation is back ON.

## In progress
- [ ] Voice/video with Agora: waiting for the user to enter AGORA_APP_ID and AGORA_APP_CERTIFICATE

## Next
- [ ] Voice/video with Agora (user has App ID + App Certificate: request them as secrets; server-side token generation; voice_sessions table; never LiveKit)
- [ ] File/image/video/audio attachments and avatars (storage)
- [ ] Typing indicator, read receipts, pins, forwarding, mentions, message search, link previews
- [ ] Server moderation: bans, mutes, audit log, custom roles/permissions, ownership transfer
- [ ] Notifications (in-app, sounds, push), per-channel settings
- [ ] Settings: light theme, language, hotkeys, privacy, sessions list, sign out everywhere, delete account, change email
- [ ] Branded auth emails (needs the user's own email domain)
- [ ] Reports, support page, custom emoji, starred messages
- [ ] Desktop installers (Electron zip for Windows/macOS); native Android/iOS store apps are not available in this project
