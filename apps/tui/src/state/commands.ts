export type CommandId =
  | "startTest"
  | "continueTest"
  | "openStats"
  | "openHistory"
  | "openTags"
  | "openLibrary"
  | "openSessions"
  | "openSettings"
  | "openHelp"
  | "goDashboard"
  | "togglePunctuation"
  | "toggleNumbers"
  | "toggleResultSaving"
  | "toggleCompactMode"
  | "togglePromptTags"
  | "modeWords"
  | "modeTime"
  | "words25"
  | "time30"
  | "quote"
  | "modeCustom"
  | "modeZen"
  | "quoteShort"
  | "quoteMedium"
  | "quoteLong"
  | "languageEnglish"
  | "languageEnglish1k"
  | "themeSerikaDark"
  | "theme9009"
  | "restart"
  | "exportHistory"
  | "exportHistoryCsv"
  | "exportStatsSummary"
  | "exportSelectedResult"
  | "deleteSelectedResult"
  | "createFreeSession"
  | "createTenTestSession"
  | "endSession"
  | "editResultTags"
  | "editDefaultTags"
  | "createCustomText"
  | "toggleQuoteFavorite"
  | "testFavoriteQuotesOnly"
  | "tagResultDaily"
  | "tagResultWarmup"
  | "filterHistoryWords"
  | "filterHistoryTime"
  | "filterHistoryQuote"
  | "clearHistoryFilter"
  | "sortHistoryBestWpm"
  | "filterSelectedTag"
  | "practiceMissedWords";

export type CommandDefinition = {
  id: CommandId;
  title: string;
  group: string;
  keywords: string[];
  keyHint?: string;
  contextual?: boolean;
};

export type CommandMatch = CommandDefinition & {
  score: number;
};

export const COMMAND_DEFINITIONS: readonly CommandDefinition[] = [
  {
    id: "startTest",
    title: "Start test",
    group: "test",
    keywords: ["type", "typing", "begin"],
    keyHint: "enter",
  },
  {
    id: "continueTest",
    title: "Continue test",
    group: "test",
    keywords: ["next", "again", "new content"],
    keyHint: "c",
    contextual: true,
  },
  {
    id: "restart",
    title: "Restart test",
    group: "test",
    keywords: ["redo", "reset"],
    keyHint: "ctrl+r",
  },
  {
    id: "openStats",
    title: "Open stats",
    group: "navigation",
    keywords: ["statistics", "analytics"],
    keyHint: "s",
  },
  {
    id: "openHistory",
    title: "Open history",
    group: "navigation",
    keywords: ["results", "saved"],
    keyHint: "h",
  },
  {
    id: "openTags",
    title: "Open tags",
    group: "navigation",
    keywords: ["labels"],
    keyHint: "#",
  },
  {
    id: "openLibrary",
    title: "Open library",
    group: "navigation",
    keywords: ["custom texts quotes favorites"],
    keyHint: "l",
  },
  {
    id: "openSessions",
    title: "Open sessions",
    group: "navigation",
    keywords: ["practice", "focus"],
    keyHint: "p",
  },
  {
    id: "openSettings",
    title: "Open settings",
    group: "navigation",
    keywords: ["config", "preferences"],
    keyHint: "ctrl+s",
  },
  {
    id: "openHelp",
    title: "Open help",
    group: "navigation",
    keywords: ["keys", "shortcuts"],
    keyHint: "?",
  },
  {
    id: "goDashboard",
    title: "Go to dashboard",
    group: "navigation",
    keywords: ["home", "menu", "main"],
    keyHint: "m",
  },
  {
    id: "togglePunctuation",
    title: "Toggle punctuation",
    group: "settings",
    keywords: ["punctuation", "symbols"],
    keyHint: "1",
  },
  {
    id: "toggleNumbers",
    title: "Toggle numbers",
    group: "settings",
    keywords: ["digits"],
    keyHint: "2",
  },
  {
    id: "toggleResultSaving",
    title: "Toggle result saving",
    group: "settings",
    keywords: ["save persistence local"],
  },
  {
    id: "toggleCompactMode",
    title: "Toggle compact mode",
    group: "settings",
    keywords: ["appearance dense"],
  },
  {
    id: "togglePromptTags",
    title: "Toggle tag prompt after test",
    group: "settings",
    keywords: ["tags prompt result"],
  },
  {
    id: "modeWords",
    title: "Set mode words",
    group: "settings",
    keywords: ["test words"],
    keyHint: "w",
  },
  {
    id: "modeTime",
    title: "Set mode time",
    group: "settings",
    keywords: ["test timed"],
    keyHint: "t",
  },
  {
    id: "words25",
    title: "Set words 25",
    group: "settings",
    keywords: ["mode words twenty five"],
    keyHint: "3",
  },
  {
    id: "time30",
    title: "Set time 30",
    group: "settings",
    keywords: ["mode time thirty seconds"],
    keyHint: "4",
  },
  {
    id: "quote",
    title: "Set quote mode",
    group: "settings",
    keywords: ["quotes"],
  },
  {
    id: "modeCustom",
    title: "Set custom mode",
    group: "settings",
    keywords: ["custom text saved practice"],
  },
  {
    id: "modeZen",
    title: "Set zen mode",
    group: "settings",
    keywords: ["zen free"],
  },
  {
    id: "quoteShort",
    title: "Set quote short",
    group: "settings",
    keywords: ["quote length short"],
  },
  {
    id: "quoteMedium",
    title: "Set quote medium",
    group: "settings",
    keywords: ["quote length medium"],
  },
  {
    id: "quoteLong",
    title: "Set quote long",
    group: "settings",
    keywords: ["quote length long"],
  },
  {
    id: "languageEnglish",
    title: "Set language english",
    group: "settings",
    keywords: ["language"],
  },
  {
    id: "languageEnglish1k",
    title: "Set language english 1k",
    group: "settings",
    keywords: ["language english_1k"],
  },
  {
    id: "themeSerikaDark",
    title: "Set config theme serika dark",
    group: "appearance",
    keywords: ["theme colors serika_dark restart"],
  },
  {
    id: "theme9009",
    title: "Set config theme 9009",
    group: "appearance",
    keywords: ["theme colors restart"],
  },
  {
    id: "exportHistory",
    title: "Export filtered history JSON",
    group: "history",
    keywords: ["export all results json"],
  },
  {
    id: "exportHistoryCsv",
    title: "Export filtered history CSV",
    group: "history",
    keywords: ["export all results csv spreadsheet"],
  },
  {
    id: "exportStatsSummary",
    title: "Export stats summary",
    group: "stats",
    keywords: ["export statistics json"],
  },
  {
    id: "exportSelectedResult",
    title: "Export selected result",
    group: "history",
    keywords: ["export current detail"],
    keyHint: "e",
    contextual: true,
  },
  {
    id: "deleteSelectedResult",
    title: "Delete selected result",
    group: "history",
    keywords: ["remove current detail"],
    keyHint: "d",
    contextual: true,
  },
  {
    id: "createFreeSession",
    title: "Create free session",
    group: "session",
    keywords: ["practice focus"],
    contextual: true,
  },
  {
    id: "createTenTestSession",
    title: "Create 10 test session",
    group: "session",
    keywords: ["practice fixed"],
    contextual: true,
  },
  {
    id: "endSession",
    title: "End active session",
    group: "session",
    keywords: ["stop finish complete"],
    keyHint: "x",
    contextual: true,
  },
  {
    id: "editResultTags",
    title: "Edit result tags",
    group: "result",
    keywords: ["tag labels current"],
    keyHint: "#",
    contextual: true,
  },
  {
    id: "editDefaultTags",
    title: "Edit default tags",
    group: "tags",
    keywords: ["quick tags defaults"],
  },
  {
    id: "createCustomText",
    title: "Create custom text",
    group: "library",
    keywords: ["saved custom practice text"],
    contextual: true,
  },
  {
    id: "toggleQuoteFavorite",
    title: "Toggle quote favorite",
    group: "library",
    keywords: ["favorite current quote save remove"],
    keyHint: "f",
    contextual: true,
  },
  {
    id: "testFavoriteQuotesOnly",
    title: "Test favorite quotes",
    group: "library",
    keywords: ["favorite quote pool random"],
    contextual: true,
  },
  {
    id: "tagResultDaily",
    title: "Tag current result Daily",
    group: "tags",
    keywords: ["quick tag daily"],
    contextual: true,
  },
  {
    id: "tagResultWarmup",
    title: "Tag current result Warmup",
    group: "tags",
    keywords: ["quick tag warmup"],
    contextual: true,
  },
  {
    id: "filterHistoryWords",
    title: "Filter history words",
    group: "history",
    keywords: ["quick filter mode words"],
  },
  {
    id: "filterHistoryTime",
    title: "Filter history time",
    group: "history",
    keywords: ["quick filter mode time"],
  },
  {
    id: "filterHistoryQuote",
    title: "Filter history quote",
    group: "history",
    keywords: ["quick filter mode quote"],
  },
  {
    id: "clearHistoryFilter",
    title: "Clear history filter",
    group: "history",
    keywords: ["quick filter reset"],
  },
  {
    id: "sortHistoryBestWpm",
    title: "Sort history by best WPM",
    group: "history",
    keywords: ["quick filter sort fastest"],
  },
  {
    id: "filterSelectedTag",
    title: "Filter history by selected tag",
    group: "tags",
    keywords: ["quick filter tag"],
    contextual: true,
  },
  {
    id: "practiceMissedWords",
    title: "Practice missed words",
    group: "test",
    keywords: ["weak words mistakes"],
    contextual: true,
  },
];

export function matchCommands(
  commands: readonly CommandDefinition[],
  query: string,
): CommandMatch[] {
  const normalized = normalizeQuery(query);
  const matches = commands
    .map((command) => ({
      ...command,
      score: commandScore(command, normalized),
    }))
    .filter((command) => command.score >= 0)
    .sort(
      (left, right) =>
        right.score - left.score ||
        left.title.length - right.title.length ||
        left.title.localeCompare(right.title),
    );
  return matches;
}

export function commandScore(
  command: CommandDefinition,
  normalizedQuery: string,
): number {
  if (normalizedQuery.length === 0) return command.contextual === true ? 20 : 0;
  const haystacks = [
    { value: command.title, primary: true },
    { value: command.id, primary: true },
    { value: command.group, primary: false },
    ...command.keywords.map((value) => ({ value, primary: false })),
  ].map((haystack) => ({
    ...haystack,
    value: haystack.value.toLowerCase(),
  }));
  let best = -1;
  for (const haystack of haystacks) {
    const exact = haystack.primary ? 140 : 75;
    const prefix = haystack.primary ? 120 : 70;
    const wordPrefix = haystack.primary ? 110 : 60;
    const includes = haystack.primary ? 80 : 45;
    const subsequence = haystack.primary ? 35 : 20;
    if (haystack.value === normalizedQuery) best = Math.max(best, exact);
    if (haystack.value.startsWith(normalizedQuery)) {
      best = Math.max(best, prefix);
    }
    if (wordPrefixMatch(haystack.value, normalizedQuery)) {
      best = Math.max(best, wordPrefix);
    }
    if (haystack.value.includes(normalizedQuery))
      best = Math.max(best, includes);
    if (subsequenceMatch(haystack.value, normalizedQuery)) {
      best = Math.max(best, subsequence);
    }
  }
  return best;
}

function normalizeQuery(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/gu, " ");
}

function wordPrefixMatch(value: string, query: string): boolean {
  return value.split(/\s+/u).some((word) => word.startsWith(query));
}

function subsequenceMatch(value: string, query: string): boolean {
  let index = 0;
  for (const char of value) {
    if (char === query[index]) index += 1;
    if (index === query.length) return true;
  }
  return query.length === 0;
}
