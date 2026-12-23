const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Ngày hiện tại theo giờ Việt Nam (YYYY-MM-DD). `toISOString()` trực tiếp sẽ lùi một ngày trong khoảng 0h–7h sáng. */
export const vietnamToday = (addDays = 0): string =>
  new Date(Date.now() + VIETNAM_OFFSET_MS + addDays * 24 * 60 * 60 * 1000)
    .toISOString()
    .substring(0, 10);

/** Tháng hiện tại theo giờ Việt Nam (YYYY-MM). */
export const vietnamMonth = (): string => vietnamToday().substring(0, 7);
