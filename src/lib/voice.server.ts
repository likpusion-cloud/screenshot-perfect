import agoraToken from "agora-token";

const TOKEN_TTL_SECONDS = 60 * 60;

export function buildRtcToken(
  appId: string,
  certificate: string,
  channel: string,
  account: string,
) {
  const { RtcTokenBuilder, RtcRole } = agoraToken;
  const token = RtcTokenBuilder.buildTokenWithUserAccount(
    appId,
    certificate,
    channel,
    account,
    RtcRole.PUBLISHER,
    TOKEN_TTL_SECONDS,
    TOKEN_TTL_SECONDS,
  );
  return { token, expiresIn: TOKEN_TTL_SECONDS };
}
