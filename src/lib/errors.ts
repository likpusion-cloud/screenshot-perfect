const MAP: Record<string, string> = {
  user_not_found: "Пользователь не найден",
  cannot_add_self: "Нельзя добавить самого себя",
  already_friends: "Вы уже друзья",
  blocked: "Этому пользователю нельзя написать",
  members_must_be_friends: "Добавлять можно только друзей",
  invalid_member_count: "Выберите от 1 до 9 друзей",
  group_full: "В группе может быть не больше 10 человек",
  invite_not_found: "Приглашение не найдено",
  invite_expired: "Срок действия приглашения истёк",
  invite_used_up: "Приглашение больше не действует",
  request_not_found: "Запрос не найден",
  forbidden: "Недостаточно прав",
  profiles_username_key: "Это имя пользователя уже занято",
  profiles_username_format:
    "Имя пользователя: 3–24 символа, латиница, цифры, точка и подчёркивание",
  "Invalid login credentials": "Неверная почта или пароль",
  "Email not confirmed": "Почта не подтверждена. Откройте ссылку из письма.",
  "User already registered": "Эта почта уже зарегистрирована",
  "Password should be": "Пароль слишком простой или короткий",
  "rate limit": "Слишком много попыток. Попробуйте чуть позже.",
};

export function errorText(e: unknown): string {
  const message =
    e instanceof Error
      ? e.message
      : typeof e === "object" && e !== null && "message" in e
        ? String((e as { message: unknown }).message)
        : "";
  for (const [key, text] of Object.entries(MAP)) {
    if (message.includes(key)) return text;
  }
  return message || "Что-то пошло не так. Попробуйте ещё раз.";
}
