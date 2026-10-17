export type Locale = "ja" | "en";

export type Messages = {
  appName: string;
  appTagline: string;
  nav: { create: string; createShort: string; home: string };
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
    footer: string;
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
      rangeStart: string;
      rangeEnd: string;
      specificDays: string;
      timeWindow: string;
      timeStart: string;
      timeEnd: string;
      submit: string;
      submitting: string;
    };
    success: {
      title: string;
      shareLabel: string;
      resultsLabel: string;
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
    submit: string;
    submitting: string;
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
    noResponses: string;
    shareLink: string;
    copy: string;
    copied: string;
    slotCount: string;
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
    footer: "© 2026 あうとき (Autoki)",
  },
  create: {
    title: "イベントを作成",
    subtitle: "候補日時を設定して、共有リンクを取得しましょう",
    form: {
      titleLabel: "イベント名",
      titlePlaceholder: "例: プロジェクト定例ミーティング",
      timezoneLabel: "主催者のタイムゾーン",
      dateModeLabel: "候補日の選び方",
      dateModeRange: "期間で指定",
      dateModeSpecific: "日付を個別に選択",
      rangeStart: "開始日",
      rangeEnd: "終了日",
      specificDays: "候補日（複数選択可）",
      timeWindow: "時間帯（主催者の現地時間）",
      timeStart: "開始",
      timeEnd: "終了",
      submit: "イベントを作成",
      submitting: "作成中…",
    },
    success: {
      title: "イベントを作成しました",
      shareLabel: "共有リンク（参加者用）",
      resultsLabel: "結果ページ（主催者用・要秘密キー）",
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
    subtitle: "クリックで都合の良い時間帯を選んでください（複数可）",
    nameLabel: "表示名",
    namePlaceholder: "例: 田中",
    timezoneLabel: "あなたのタイムゾーン",
    selectedCount: "{count} 件選択中",
    submit: "回答を送信",
    submitting: "送信中…",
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
    subtitle: "参加者の回答をもとに、重なる時間帯を表示しています",
    responses: "回答数",
    people: "名",
    bestSlots: "おすすめの時間帯",
    attendees: "参加可能",
    heatmap: "ヒートマップ",
    noResponses: "まだ回答がありません。共有リンクを送って回答を集めましょう。",
    shareLink: "共有リンク",
    copy: "コピー",
    copied: "コピーしました",
    slotCount: "{count} 名が参加可能",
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
  },
  landing: {
    badge: "Timezone scheduling made simple",
    title: "Find when everyone",
    titleHighlight: "can meet",
    description:
      "Share candidate times once. Invitees pick availability in their local timezone. Organizers see overlapping slots in a heatmap. No login required — just share a link.",
    cta: "Get started free",
    ctaSecondary: "How it works",
    features: {
      title: "Why Autoki",
      share: {
        title: "Share a link",
        description: "Send a short URL via Slack or email. No account needed.",
      },
      timezone: {
        title: "Auto timezone conversion",
        description: "Invitees see and pick slots in their local time.",
      },
      overlap: {
        title: "Visualize overlap",
        description: "Heatmap highlights the best times for the group.",
      },
    },
    steps: {
      title: "Three simple steps",
      step1: "Set event title and candidate times",
      step2: "Share the link with participants",
      step3: "Pick the best overlapping slot",
    },
    footer: "© 2026 Autoki (あうとき)",
  },
  create: {
    title: "Create event",
    subtitle: "Set candidate times and get a shareable link",
    form: {
      titleLabel: "Event title",
      titlePlaceholder: "e.g. Weekly project sync",
      timezoneLabel: "Organizer timezone",
      dateModeLabel: "Date selection",
      dateModeRange: "Date range",
      dateModeSpecific: "Specific days",
      rangeStart: "Start date",
      rangeEnd: "End date",
      specificDays: "Candidate days (multi-select)",
      timeWindow: "Time window (organizer local time)",
      timeStart: "From",
      timeEnd: "To",
      submit: "Create event",
      submitting: "Creating…",
    },
    success: {
      title: "Event created",
      shareLabel: "Share link (for invitees)",
      resultsLabel: "Results page (organizer · secret key required)",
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
    subtitle: "Click time slots you can attend (multiple allowed)",
    nameLabel: "Display name",
    namePlaceholder: "e.g. Alex",
    timezoneLabel: "Your timezone",
    selectedCount: "{count} selected",
    submit: "Submit availability",
    submitting: "Submitting…",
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
    subtitle: "Overlapping availability based on participant responses",
    responses: "Responses",
    people: "",
    bestSlots: "Best time slots",
    attendees: "Available",
    heatmap: "Heatmap",
    noResponses: "No responses yet. Share the link to collect availability.",
    shareLink: "Share link",
    copy: "Copy",
    copied: "Copied",
    slotCount: "{count} can attend",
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
