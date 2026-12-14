# Discore roadmap

## Done
- [x] Stage 1: sign-up/sign-in, profiles, friends, DMs, group chats, servers, text/voice channel creation, invites, realtime messages, replies, reactions, edit/delete, installable app (manifest). Verified 2026-12-14 with two test accounts (testa_*/testb_*); email confirmation is back ON.

- [x] Voice/video with Agora (server-minted tokens, voice channels, private/group calls, camera, mute, deafen, per-user volume, device picker, incoming call notice, hang-up cleanup, reconnect). Verified 2026-12-14 with two browsers in preview.

## To verify
- [ ] Screen sharing on a real desktop browser (could not be exercised in the automated check)
- [ ] Agora token minting on the published site (verified in preview only) and reachability from Russia without VPN (only the owner can test)

## Next
- [ ] Voice extras: move members between channels, push-to-talk, camera and screen at the same time
- [ ] File/image/video/audio attachments and avatars (storage)
- [ ] Typing indicator, read receipts, pins, forwarding, mentions, message search, link previews
- [ ] Server moderation: bans, mutes, audit log, custom roles/permissions, ownership transfer
- [ ] Notifications (in-app, sounds, push), per-channel settings
- [ ] Settings: light theme, language, hotkeys, privacy, sessions list, sign out everywhere, delete account, change email
- [ ] Branded auth emails (needs the user's own email domain)
- [ ] Reports, support page, custom emoji, starred messages
- [ ] Desktop installers (Electron zip for Windows/macOS); native Android/iOS store apps are not available in this project
