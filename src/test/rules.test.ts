import { describe, expect, it } from "vitest";
import { USERNAME_RE } from "@/lib/username";
import { presenceOf } from "@/lib/presence";

describe("username rule", () => {
  it("accepts 3-24 lowercase latin letters, digits, dot and underscore", () => {
    expect(USERNAME_RE.test("fogen1")).toBe(true);
    expect(USERNAME_RE.test("a_b.c")).toBe(true);
  });
  it("rejects short, long, uppercase and cyrillic names", () => {
    expect(USERNAME_RE.test("ab")).toBe(false);
    expect(USERNAME_RE.test("a".repeat(25))).toBe(false);
    expect(USERNAME_RE.test("Kotyara")).toBe(false);
    expect(USERNAME_RE.test("котяра")).toBe(false);
  });
});

describe("presence shown to other people", () => {
  const now = Date.parse("2026-12-14T12:00:00Z");
  const seen = (secondsAgo: number) => new Date(now - secondsAgo * 1000).toISOString();
  it("shows the chosen status while the person was seen recently", () => {
    expect(presenceOf({ status: "dnd", last_seen_at: seen(30) }, now)).toBe("dnd");
  });
  it("shows invisible people as offline", () => {
    expect(presenceOf({ status: "invisible", last_seen_at: seen(5) }, now)).toBe("offline");
  });
  it("shows people not seen for a few minutes as offline", () => {
    expect(presenceOf({ status: "online", last_seen_at: seen(600) }, now)).toBe("offline");
  });
});

import { voiceChannelName } from "@/lib/voice-room";

describe("voice room name", () => {
  const id = "3f2b1c9e-0a4d-4f6b-9c1e-7d8a5b2c4e10";
  it("differs between a chat call and a server voice channel and fits Agora's 64 chars", () => {
    expect(voiceChannelName("chat", id)).toBe("c_3f2b1c9e0a4d4f6b9c1e7d8a5b2c4e10");
    expect(voiceChannelName("channel", id)).toBe("v_3f2b1c9e0a4d4f6b9c1e7d8a5b2c4e10");
    expect(voiceChannelName("channel", id).length).toBeLessThanOrEqual(64);
  });
});
