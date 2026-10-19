export type Locale = "ja" | "en";

export type Messages = {
  appName: string;
  appTagline: string;
  nav: {
    create: string;
    createShort: string;
    home: string;
    timeDiff: string;
    timeDiffShort: string;
  };
  landing: {
    badge: string;
    title: string;
    titleHighlight: string;
    description: string;
    cta: string;
    ctaSecondary: string;
    features: {
      title: string;
      share: { title: string; description: string };
      timezone: { title: string; description: string };
      overlap: { title: string; description: string };
    };
    steps: {
      title: string;
      step1: string;
      step2: string;
      step3: string;
    };
    timeDiffTitle: string;
    timeDiffBody: string;
    timeDiffAll: string;
    footerTimeDiff: string;
    footer: string;
    preview: { title: string; when: string; overlap: string };
  };
  guide: {
    create: { title: string; steps: [string, string, string] };
    share: { title: string; steps: [string, string, string] };
    answer: { title: string; steps: [string, string, string] };
    results: { title: string; steps: [string, string, string] };
  };
  create: {
    title: string;
    subtitle: string;
    form: {
      titleLabel: string;
      titlePlaceholder: string;
      timezoneLabel: string;
      dateModeLabel: string;
      dateModeRange: string;
      dateModeSpecific: string;
      dateModeDatetimes: string;
      rangeStart: string;
      rangeEnd: string;
      specificDays: string;
      datetimesLabel: string;
      datetimeDate: string;
      datetimeTime: string;
      addDatetime: string;
      removeDatetime: string;
      emptyDatetimes: string;
      slotDuration: string;
      durationMinutes: string;
      timeWindow: string;
      timeStart: string;
      timeEnd: string;
      submit: string;
      submitting: string;
    };
    prefill: string;
    prefillWith: string;
    success: {
      title: string;
      shareLabel: string;
      shareHint: string;
      resultsLabel: string;
      saveResultsWarning: string;
      copy: string;
      copied: string;
      openShare: string;
      openResults: string;
      createAnother: string;
    };
    errors: {
      titleRequired: string;
      datesRequired: string;
      timeInvalid: string;
      generic: string;
    };
  };
  share: {
    loading: string;
    notFound: string;
    title: string;
    subtitle: string;
    nameLabel: string;
    namePlaceholder: string;
    timezoneLabel: string;
    selectedCount: string;
    selectedSummary: string;
    submit: string;
    submitting: string;
    updateSubmit: string;
    alreadyAnswered: string;
    alreadyAnsweredCta: string;
    yes: string;
    maybe: string;
    no: string;
    legend: string;
    success: {
      title: string;
      description: string;
      update: string;
    };
    errors: {
      nameRequired: string;
      slotsRequired: string;
      generic: string;
    };
    organizerTime: string;
    yourTime: string;
  };
  results: {
    loading: string;
    unauthorized: string;
    notFound: string;
    title: string;
    subtitle: string;
    responses: string;
    people: string;
    bestSlots: string;
    attendees: string;
    heatmap: string;
    heatmapHint: string;
    noResponses: string;
    shareLink: string;
    copy: string;
    copied: string;
    slotCount: string;
    timezoneLabel: string;
    personTable: string;
    everyoneCanAttend: string;
    everyoneYes: string;
    yesCount: string;
    maybeCount: string;
    noCount: string;
    score: string;
  };
  common: {
    language: string;
    ja: string;
    en: string;
    hour: string;
  };
};

export const ja: Messages = {
  appName: "あうとき",
  appTagline: "Autoki",
  nav: {
    create: "イベントを作成",
    createShort: "作成",
    home: "ホーム",
    timeDiff: "時差",
    timeDiffShort: "時差",
  },
  landing: {
    badge: "タイムゾーン調整、これ一つ",
    title: "みんなが都合のいい時間を、",
    titleHighlight: "すぐ見つける",
    description:
      "候補日時を共有するだけ。参加者は自分のタイムゾーンで空き時間を選び、主催者は重なる時間帯をヒートマップで確認できます。ログイン不要、リンクを送るだけ。",
    cta: "無料で始める",
    ctaSecondary: "使い方を見る",
    features: {
      title: "こんなときに",
      share: {
        title: "リンクを共有",
        description: "短いURLをSlackやメールで送るだけ。アカウント登録は不要です。",
      },
      timezone: {
        title: "タイムゾーン自動変換",
        description: "参加者は自分の現地時間で候補を選べます。",
      },
      overlap: {
        title: "重なる時間を可視化",
        description: "ヒートマップで最多参加可能な時間帯が一目でわかります。",
      },
    },
    steps: {
      title: "3ステップで完了",
      step1: "イベント名と候補日時を設定",
      step2: "共有リンクを参加者に送付",
      step3: "回答を集めて最適な時間を決定",
    },
    timeDiffTitle: "都市ごとの時差",
    timeDiffBody:
      "東京とニューヨーク、ロンドン、シンガポールなど。いまの時差、サマータイム、会議が重なる時間を都市の組み合わせごとに掲載しています。",
    timeDiffAll: "すべての都市ペアを見る",
    footerTimeDiff: "都市ごとの時差",
    footer: "© 2026 あうとき (Autoki)",
    preview: {
      title: "定例ミーティング",
      when: "9/10–9/12 · 9:00–18:00 JST",
      overlap: "3名が 9/11 14:00 に参加可能",
    },
  },
  guide: {
    create: {
      title: "作成の流れ",
      steps: [
        "イベント名とタイムゾーンを決める",
        "期間×時間枠、または個別の日時を追加する",
        "作成後、結果リンクを必ず保存する",
      ],
    },
    share: {
      title: "リンクの使い方",
      steps: [
        "このURLを参加者に送る",
        "結果ページのURLは秘密キー付きです。必ず保存してください",
        "回答が集まったら結果で重なりを確認",
      ],
    },
    answer: {
      title: "回答のしかた",
      steps: [
        "表示名とタイムゾーンを確認",
        "各時間を「行ける / たぶん / 不可」で選ぶ（タップで切替）",
        "送信後、同じブラウザなら「回答済み・変更する」から直せます",
      ],
    },
    results: {
      title: "結果の見方",
      steps: [
        "タイムゾーンを切り替えて現地時間で確認",
        "ヒートマップの強調枠は全員が参加できる時間",
        "参加者ごとの表で ○ / たぶん / × を確認",
      ],
    },
  },
  create: {
    title: "イベントを作成",
    subtitle: "候補日時を設定して、共有リンクを取得しましょう",
    form: {
      titleLabel: "イベント名",
      titlePlaceholder: "例: プロジェクト定例ミーティング",
      timezoneLabel: "主催者のタイムゾーン",
      dateModeLabel: "候補の選び方",
      dateModeRange: "期間で指定",
      dateModeSpecific: "日付を個別に選択",
      dateModeDatetimes: "日時を個別に追加",
      rangeStart: "開始日",
      rangeEnd: "終了日",
      specificDays: "候補日（複数選択可）",
      datetimesLabel: "候補日時（主催者の現地時間）",
      datetimeDate: "日付",
      datetimeTime: "時刻",
      addDatetime: "追加",
      removeDatetime: "削除",
      emptyDatetimes: "まだ日時がありません。上から追加してください。",
      slotDuration: "1枠の長さ",
      durationMinutes: "{count}分",
      timeWindow: "時間帯（主催者の現地時間）",
      timeStart: "開始",
      timeEnd: "終了",
      submit: "イベントを作成",
      submitting: "作成中…",
    },
    prefill: "{zone} を主催者のタイムゾーンに設定しました。",
    prefillWith:
      "{zone} を主催者のタイムゾーンに設定しました。{guest} の参加者は、共有リンクを開いて自分の現地時間で回答できます。",
    success: {
      title: "イベントを作成しました",
      shareLabel: "共有リンク（参加者用）",
      shareHint: "このURLを参加者に送る",
      resultsLabel: "結果ページ（主催者用・要秘密キー）",
      saveResultsWarning:
        "結果ページのURLには秘密キーが含まれます。ブックマークするかコピーして必ず保存してください。このページを閉じると復元できません。",
      copy: "コピー",
      copied: "コピーしました",
      openShare: "共有ページを開く",
      openResults: "結果を見る",
      createAnother: "別のイベントを作成",
    },
    errors: {
      titleRequired: "イベント名を入力してください",
      datesRequired: "候補日を指定してください",
      timeInvalid: "終了時間は開始時間より後にしてください",
      generic: "作成に失敗しました。もう一度お試しください。",
    },
  },
  share: {
    loading: "読み込み中…",
    notFound: "イベントが見つかりません",
    title: "空き時間を選択",
    subtitle: "タップで「行ける → たぶん → 不可」と切り替わります",
    nameLabel: "表示名",
    namePlaceholder: "例: 田中",
    timezoneLabel: "あなたのタイムゾーン",
    selectedCount: "{count} 件回答中",
    selectedSummary: "○{yes}  /  たぶん{maybe}",
    submit: "回答を送信",
    submitting: "送信中…",
    updateSubmit: "回答を更新",
    alreadyAnswered: "このブラウザでは回答済みです。",
    alreadyAnsweredCta: "回答済み・変更する",
    yes: "行ける",
    maybe: "たぶん",
    no: "不可",
    legend: "凡例",
    success: {
      title: "回答を送信しました",
      description: "ご協力ありがとうございます。主催者が結果を確認します。",
      update: "回答を変更する",
    },
    errors: {
      nameRequired: "表示名を入力してください",
      slotsRequired: "少なくとも1つの時間帯を選んでください",
      generic: "送信に失敗しました。もう一度お試しください。",
    },
    organizerTime: "主催者時間",
    yourTime: "あなたの時間",
  },
  results: {
    loading: "読み込み中…",
    unauthorized: "結果を表示する権限がありません",
    notFound: "イベントが見つかりません",
    title: "集計結果",
    subtitle: "○=1、たぶん=0.5 で重なりを集計しています",
    responses: "回答数",
    people: "名",
    bestSlots: "おすすめの時間帯",
    attendees: "参加可能",
    heatmap: "ヒートマップ",
    heatmapHint: "列が日付、行が時刻です。枠線は全員が参加できる時間です。",
    noResponses: "まだ回答がありません。共有リンクを送って回答を集めましょう。",
    shareLink: "共有リンク",
    copy: "コピー",
    copied: "コピーしました",
    slotCount: "スコア {count}（○{yes} / たぶん{maybe}）",
    timezoneLabel: "表示タイムゾーン",
    personTable: "参加者ごとの回答",
    everyoneCanAttend: "全員参加可",
    everyoneYes: "全員○",
    yesCount: "行ける",
    maybeCount: "たぶん",
    noCount: "不可",
    score: "スコア",
  },
  common: {
    language: "言語",
    ja: "日本語",
    en: "English",
    hour: "時",
  },
} satisfies Messages;

export const en = {
  appName: "Autoki",
  appTagline: "あうとき",
  nav: {
    create: "Create event",
    createShort: "Create",
    home: "Home",
    timeDiff: "Time difference",
    timeDiffShort: "Times",
  },
  landing: {
    badge: "Scheduling across time zones",
    title: "Find a time",
    titleHighlight: "everyone can make",
    description:
      "Share a few times that could work. Everyone else answers in their own time zone, and the overlap shows up on a heatmap. No account — send a link and you're done.",
    cta: "Start for free",
    ctaSecondary: "See how it works",
    features: {
      title: "Made for more than one clock",
      share: {
        title: "One link",
        description: "Drop it in Slack, email, or a chat. Nobody has to sign up.",
      },
      timezone: {
        title: "Their time, not yours",
        description: "Each person sees the options in their own local time.",
      },
      overlap: {
        title: "See the overlap",
        description: "A heatmap shows the hours the most people can actually make.",
      },
    },
    steps: {
      title: "Three steps",
      step1: "Name the event and add times that might work",
      step2: "Send the link",
      step3: "Pick the hour that overlaps",
    },
    timeDiffTitle: "Time difference by city",
    timeDiffBody:
      "Tokyo and New York, London and Singapore, and the other pairs people actually meet across. Each page has the current gap, daylight saving, and the best time for a meeting.",
    timeDiffAll: "Browse every city pair",
    footerTimeDiff: "Time difference by city",
    footer: "© 2026 Autoki (あうとき)",
    preview: {
      title: "Weekly sync",
      when: "Sep 10–12 · 9:00–18:00 JST",
      overlap: "3 people can make Sep 11 at 2:00 p.m.",
    },
  },
  guide: {
    create: {
      title: "How to create",
      steps: [
        "Set a title and timezone",
        "Choose a date range × slots, or add individual date-times",
        "After creating, save the results link",
      ],
    },
    share: {
      title: "Share these links",
      steps: [
        "Send this URL to participants",
        "The results URL includes a secret key — save it now",
        "Open results once answers come in",
      ],
    },
    answer: {
      title: "How to answer",
      steps: [
        "Enter your name and check your timezone",
        "Tap each slot to cycle Yes → Maybe → No",
        "On this browser you can reopen “Answered · edit” later",
      ],
    },
    results: {
      title: "How to read results",
      steps: [
        "Switch timezone to view local times",
        "Highlighted cells are slots everyone can attend",
        "Use the per-person table for Yes / Maybe / No",
      ],
    },
  },
  create: {
    title: "Create event",
    subtitle: "Set candidate times and get a shareable link",
    form: {
      titleLabel: "Event title",
      titlePlaceholder: "e.g. Weekly project sync",
      timezoneLabel: "Organizer timezone",
      dateModeLabel: "How to pick candidates",
      dateModeRange: "Date range",
      dateModeSpecific: "Specific days",
      dateModeDatetimes: "Individual date-times",
      rangeStart: "Start date",
      rangeEnd: "End date",
      specificDays: "Candidate days (multi-select)",
      datetimesLabel: "Candidate date-times (organizer local time)",
      datetimeDate: "Date",
      datetimeTime: "Time",
      addDatetime: "Add",
      removeDatetime: "Remove",
      emptyDatetimes: "No date-times yet. Add one above.",
      slotDuration: "Slot length",
      durationMinutes: "{count} min",
      timeWindow: "Time window (organizer local time)",
      timeStart: "From",
      timeEnd: "To",
      submit: "Create event",
      submitting: "Creating…",
    },
    prefill: "Organizer timezone set to {zone}.",
    prefillWith:
      "Organizer timezone set to {zone}. People in {guest} open the share link and answer in their own local time.",
    success: {
      title: "Event created",
      shareLabel: "Share link (for invitees)",
      shareHint: "Send this URL to participants",
      resultsLabel: "Results page (organizer · secret key required)",
      saveResultsWarning:
        "The results URL includes a secret key. Bookmark or copy it now — you cannot recover it if you leave this page.",
      copy: "Copy",
      copied: "Copied",
      openShare: "Open share page",
      openResults: "View results",
      createAnother: "Create another event",
    },
    errors: {
      titleRequired: "Please enter an event title",
      datesRequired: "Please select candidate dates",
      timeInvalid: "End time must be after start time",
      generic: "Failed to create event. Please try again.",
    },
  },
  share: {
    loading: "Loading…",
    notFound: "Event not found",
    title: "Pick your availability",
    subtitle: "Tap a slot to cycle Yes → Maybe → No",
    nameLabel: "Display name",
    namePlaceholder: "e.g. Alex",
    timezoneLabel: "Your timezone",
    selectedCount: "{count} answered",
    selectedSummary: "Yes {yes}  /  Maybe {maybe}",
    submit: "Submit availability",
    submitting: "Submitting…",
    updateSubmit: "Update availability",
    alreadyAnswered: "You already answered in this browser.",
    alreadyAnsweredCta: "Answered · edit",
    yes: "Yes",
    maybe: "Maybe",
    no: "No",
    legend: "Legend",
    success: {
      title: "Availability submitted",
      description: "Thanks! The organizer will review responses.",
      update: "Update my response",
    },
    errors: {
      nameRequired: "Please enter your display name",
      slotsRequired: "Please select at least one time slot",
      generic: "Failed to submit. Please try again.",
    },
    organizerTime: "Organizer time",
    yourTime: "Your time",
  },
  results: {
    loading: "Loading…",
    unauthorized: "You do not have permission to view results",
    notFound: "Event not found",
    title: "Results",
    subtitle: "Overlap is scored Yes = 1 and Maybe = 0.5",
    responses: "Responses",
    people: " people",
    bestSlots: "Best times",
    attendees: "Can make it",
    heatmap: "Heatmap",
    heatmapHint: "Columns are days, rows are times. Outlined cells are times everyone can attend.",
    noResponses: "No responses yet. Share the link to collect availability.",
    shareLink: "Share link",
    copy: "Copy",
    copied: "Copied",
    slotCount: "Score {count} (Yes {yes} / Maybe {maybe})",
    timezoneLabel: "Show times in",
    personTable: "Answers by person",
    everyoneCanAttend: "Everyone can attend",
    everyoneYes: "Everyone yes",
    yesCount: "Yes",
    maybeCount: "Maybe",
    noCount: "No",
    score: "Score",
  },
  common: {
    language: "Language",
    ja: "日本語",
    en: "English",
    hour: "h",
  },
} satisfies Messages;

export function getMessages(locale: Locale): Messages {
  return locale === "en" ? en : ja;
}

/** Replace {key} placeholders in translated strings. @example formatMessage("Hello {name}", { name: "World" }) */
export function formatMessage(
  template: string,
  values: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    String(values[key] ?? `{${key}}`),
  );
}
