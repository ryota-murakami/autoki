import { ko } from "@/lib/i18n/messages-ko";

export type Locale = "ja" | "en" | "ko";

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
    timezoneNote: string;
    /** Short trust line under the primary button. */
    heroNote: string;
    /** Exact totals for the hero note. `{events}` and `{answers}` are grouped. */
    heroUsage: string;
    /** Short label for the home chip row. The answer card keeps {@link Messages.landing.quickStart}. */
    heroChips: string;
    /** One short line under {@link Messages.landing.heroChips}. */
    heroChipsHint: string;
    cta: string;
    ctaSecondary: string;
    tryAnswer: string;
    seasonal: {
      kicker: string;
      title: string;
      body: string;
      cta: string;
    };
    /** Banner from December 21 through January. {@link HomePage} swaps this in for {@link Messages.landing.seasonal}. */
    seasonalNewYear: {
      kicker: string;
      title: string;
      body: string;
      cta: string;
    };
    /** Label above the use-case chips on the home hero. */
    quickStart: string;
    /** One line under {@link Messages.landing.quickStart}. */
    quickStartHint: string;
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
    useCasesTitle: string;
    useCasesBody: string;
    useCasesAll: string;
    footerTimeDiff: string;
    footerUseCases: string;
    footerCompare: string;
    footerPlanner: string;
    footerBlog: string;
    footer: string;
    preview: { title: string; when: string; overlap: string };
  };
  /**
   * Social proof from real rows. `{count}` is the exact total, already
   * grouped for the locale. Home shows both. Create shows events. The
   * answer page shows answers.
   */
  usage: {
    events: string;
    answers: string;
  };
  demo: {
    badge: string;
    lead: string;
    savedNote: string;
    answeredBy: string;
    stepsTitle: string;
    steps: [string, string, string];
    resultsLead: string;
    edit: string;
    cta: string;
    ctaHint: string;
  };
  guide: {
    create: { title: string; steps: [string, string, string]; emptyDays: string };
    createFixed: { title: string; steps: [string, string, string] };
    share: { title: string; steps: [string, string, string] };
    shareFixed: { title: string; steps: [string, string, string] };
    answer: { title: string; steps: [string, string, string] };
    answerNoMaybe: { title: string; steps: [string, string, string] };
    results: { title: string; steps: [string, string, string] };
    edit: { title: string; steps: [string, string] };
  };
  create: {
    title: string;
    subtitle: string;
    subtitleFixed: string;
    form: {
      titleLabel: string;
      titlePlaceholder: string;
      /**
       * Under the title on a new schedule form. `{period}` is the filled
       * candidate span, already localized.
       */
      candidateReadyHint: string;
      timezoneLabel: string;
      timezoneSummary: string;
      timezoneChange: string;
      timezoneClose: string;
      timezoneHint: string;
      intentSchedule: string;
      intentFixed: string;
      intentScheduleHint: string;
      intentFixedHint: string;
      fixedDate: string;
      fixedStart: string;
      fixedEnd: string;
      addFixed: string;
      removeFixed: string;
      dateModeLabel: string;
      dateModeRange: string;
      dateModeSpecific: string;
      dateModeDatetimes: string;
      /** Shown under the mode buttons. The title hint already names the filled days. */
      dateModeRangeNote: string;
      /** Same note on the edit form, without telling the organizer to create a new event. */
      dateModeRangeNoteEdit: string;
      /** Group label for the days inside a range. */
      rangeExcludeGroup: string;
      /** How to leave a day out and put it back. */
      rangeExcludeHint: string;
      /** `{kept}` days still included out of `{total}`. */
      rangeExcludeCount: string;
      /** Button name for a day that is still included. `{day}` is the long date. */
      rangeExclude: string;
      /** Button name for a day that was left out. `{day}` is the long date. */
      rangeRestore: string;
      dateModeSpecificNote: string;
      dateModeDatetimesNote: string;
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
      allowMaybeLabel: string;
      allowMaybeHint: string;
      allowMaybeConfirm: string;
      allowMaybeTurnOff: string;
      allowMaybeCancel: string;
      submit: string;
      submitting: string;
      previewLead: string;
      /** Attendance create. The schedule lead talks about candidate slots. */
      previewLeadFixed: string;
      previewCount: string;
      previewMoreDays: string;
      previewMoreTimes: string;
      previewEmpty: string;
      previewEmptyFixed: string;
    };
    edit: {
      title: string;
      subtitle: string;
      unlocked: string;
      locked: string;
      lockedFixed: string;
      resetHint: string;
      openCandidates: string;
      backToResults: string;
      save: string;
      saveTitle: string;
      saving: string;
      previewLead: string;
      previewCurrent: string;
      confirmedCleared: string;
      /** Warns before a save hides answered slots. `{people}` and `{slots}`. */
      hideAnswersConfirm: string;
      hideAnswersSave: string;
      hideAnswersCancel: string;
    };
    /** Label above the use-case chips on a blank create form. */
    quickStart: string;
    /** One line under {@link Messages.create.quickStart}. */
    quickStartHint: string;
    /** Attendance create. The schedule hint talks about find-a-time dates. */
    quickStartHintFixed: string;
    prefill: string;
    prefillWith: string;
    templateHint: string;
    /** Shown after a saved unfinished form is put back on `/create`. */
    draftRestored: string;
    /** Clears the restored draft and returns the blank create form. */
    draftStartOver: string;
    success: {
      title: string;
      shareLabel: string;
      resultsLabel: string;
      saveResultsWarning: string;
      copy: string;
      copied: string;
      shareOnLine: string;
      shareOnX: string;
      shareNative: string;
      shareText: string;
      shareTextPlain: string;
      shareTextFixed: string;
      shareTextFixedPlain: string;
      inviteLabel: string;
      inviteWithTitle: string;
      invite: string;
      inviteWithTitleFixed: string;
      inviteFixed: string;
      copyInvite: string;
      openShare: string;
      openResults: string;
      savedTitle: string;
      editCandidates: string;
      editSettings: string;
      createAnother: string;
      saved: string;
    };
    errors: {
      titleRequired: string;
      datesRequired: string;
      timeInvalid: string;
      windowTooShort: string;
      timesPassed: string;
      answersExist: string;
      titleTooLong: string;
      tooMany: string;
      rateLimited: string;
      generic: string;
    };
  };
  share: {
    loading: string;
    notFound: string;
    title: string;
    subtitle: string;
    subtitleNoMaybe: string;
    nameLabel: string;
    namePlaceholder: string;
    timezoneLabel: string;
    /** One line under the answer-form timezone select. Times follow the viewer. */
    timezoneAutoHint: string;
    selectedCount: string;
    selectedSummary: string;
    selectedSummaryNoMaybe: string;
    /** Kept for older copy. The answer form no longer shows this line. */
    idleHint: string;
    /** One line above the grid. `{verb}` is tap on a phone and click on a desktop. `{cycle}` is the mark order. */
    gridHint: string;
    verbTap: string;
    verbClick: string;
    answerCycle: string;
    answerCycleNoMaybe: string;
    submit: string;
    submitting: string;
    updateSubmit: string;
    alreadyAnswered: string;
    alreadyAnsweredCta: string;
    yes: string;
    maybe: string;
    no: string;
    unanswered: string;
    legend: string;
    success: {
      title: string;
      description: string;
      update: string;
    };
    errors: {
      nameRequired: string;
      nameTooLong: string;
      slotsRequired: string;
      maybeDisabled: string;
      rateLimited: string;
      generic: string;
    };
    organizerTime: string;
    yourTime: string;
    fixed: {
      lead: string;
      yes: string;
      no: string;
      maybe: string;
      yourTime: string;
      needChoice: string;
      submit: string;
    };
  };
  results: {
    loading: string;
    unauthorized: string;
    notFound: string;
    title: string;
    subtitle: string;
    subtitleYesOnly: string;
    responses: string;
    people: string;
    bestSlots: string;
    attendees: string;
    heatmap: string;
    heatmapHint: string;
    noResponses: string;
    /** Shown above the share buttons while the event has no answers. */
    noAnswersNudge: string;
    shareLink: string;
    copy: string;
    copied: string;
    slotCount: string;
    slotCountYes: string;
    timezoneLabel: string;
    /** One line under the results timezone select. Times follow the viewer. */
    timezoneAutoHint: string;
    personTable: string;
    everyoneCanAttend: string;
    everyoneMaybe: string;
    everyoneYes: string;
    /** Appended to a full-attendance label. `{count}` can attend, `{total}` answered. */
    headcount: string;
    /** Candidates with no marks yet. `{times}` is a joined list. */
    untouchedCandidates: string;
    /** Count, when listing every untouched clock would fill the screen. `{count}`. */
    untouchedCandidatesCount: string;
    scrollHint: string;
    yesCount: string;
    maybeCount: string;
    noCount: string;
    score: string;
    unanswered: string;
    editSettings: string;
    jumpToCandidates: string;
    candidates: {
      title: string;
      hint: string;
      date: string;
      time: string;
      addSlot: string;
      addDay: string;
      addDayHint: string;
      remove: string;
      confirmRemove: string;
      confirmRemoveYes: string;
      cancel: string;
      confirmedLocked: string;
      failed: string;
      lastSlot: string;
      invalid: string;
      exists: string;
      pending: string;
      unansweredCount: string;
    };
    attendance: {
      yes: string;
      no: string;
      maybe: string;
      empty: string;
    };
  };
  calendar: {
    addGoogle: string;
    downloadIcs: string;
    confirm: string;
    confirming: string;
    confirmChange: string;
    confirmed: string;
    confirmedState: string;
    confirmedTitle: string;
    clear: string;
    confirmFailed: string;
    awaitingOrganizer: string;
    nextTitle: string;
    nextHint: string;
    otherTimes: string;
    stickyLabel: string;
    listHint: string;
    confirmedListHint: string;
    tellTitle: string;
    tellHint: string;
    calendarTitle: string;
    decidedShareText: string;
    decidedShareTextPlain: string;
    decidedInviteWithTitle: string;
    decidedInvite: string;
    decidedInviteLabel: string;
  };
  growth: {
    participantCta: string;
    footerBrand: string;
    /** Greeting on `/create` after a participant follows a create link. */
    participantWelcome: string;
    /** Same banner after the answered event's settings are copied onto the form. */
    participantWelcomeCopied: string;
    /** Secondary action on the organizer screens. Copies this event into `/create`. */
    organizerCopy: string;
    /** Heading above `/create` for events this device already made. Hidden when there are none. */
    recentCopy: string;
    /** Notice above `/create` when this device made an event in the last hour. `{title}` is the event name. */
    recreateHint: string;
    /** Button on {@link Messages.growth.recreateHint}. Opens the edit page. */
    recreateHintEdit: string;
    /** Hides {@link Messages.growth.recreateHint} for this tab. */
    recreateHintClose: string;
    /** Dialog before create when the title matches an event from the last hour. `{title}` is that name. */
    recreateConfirm: string;
    /** Opens the edit page and does not create another event. */
    recreateConfirmEdit: string;
    /** Continues the create. The earlier event stays. */
    recreateConfirmNew: string;
    afterSubmit: {
      /** One line above the use-case chips, after the answer is saved. */
      title: string;
      /** Button. Free, no account, about a minute. */
      cta: string;
    };
  };
  datePicker: {
    prevMonth: string;
    nextMonth: string;
    dialogLabel: string;
    rangeDialogLabel: string;
    rangeHint: string;
    rangePending: string;
    chooseEnd: string;
    done: string;
    close: string;
    today: string;
  };
  /** Week controls for a range longer than two weeks. */
  weeks: {
    prev: string;
    next: string;
    jump: string;
    /** `{current}` and `{total}`. */
    position: string;
    hint: string;
    show: string;
  };
  common: {
    language: string;
    ja: string;
    en: string;
    ko: string;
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
    badge: "かんたんな日程調整",
    title: "みんなの空き時間を集めて、",
    titleHighlight: "すぐ日程を決める",
    description: "候補日を共有するだけで、重なる日がわかります。",
    timezoneNote: "海外メンバーがいても大丈夫。現地時間のまま回答できます。",
    heroNote: "ログイン不要・無料・海外メンバーもOK",
    heroUsage: "これまでに{events}件・{answers}人が利用",
    heroChips: "用途から",
    heroChipsHint: "候補日入り",
    cta: "無料で始める",
    ctaSecondary: "使い方を見る",
    tryAnswer: "回答画面を試してみる",
    seasonal: {
      kicker: "忘年会",
      title: "12月の金曜夜は、もう入っています",
      body: "タップひとつで、誰が空いているか集め始められます。",
      cta: "忘年会ではじめる",
    },
    seasonalNewYear: {
      kicker: "新年会",
      title: "1月の金曜夜は、もう入っています",
      body: "タップひとつで、誰が空いているか集め始められます。",
      cta: "新年会ではじめる",
    },
    quickStart: "用途から始める",
    quickStartHint: "候補日が入った作成画面が開きます。",
    features: {
      title: "できること",
      share: {
        title: "空き時間を集める",
        description: "候補日のリンクを送るだけ。参加者はアカウントなしで、空いている時間を選べます。",
      },
      timezone: {
        title: "海外メンバーがいても大丈夫",
        description: "別のタイムゾーンの人は、自分の現地時間のまま回答できます。",
      },
      overlap: {
        title: "日程をすぐ決める",
        description: "重なった時間が一目でわかります。いちばん人が集まれる枠を選ぶだけ。",
      },
    },
    steps: {
      title: "3ステップで完了",
      step1: "イベント名と候補日を入れる",
      step2: "リンクを送って空き時間を集める",
      step3: "重なる時間を選んで日程を決める",
    },
    timeDiffTitle: "都市ごとの時差",
    timeDiffBody:
      "海外メンバーがいるときに便利です。東京とニューヨーク、ロンドン、シンガポールなど、いまの時差と会議が重なる時間を都市ごとに掲載しています。",
    timeDiffAll: "すべての都市ペアを見る",
    useCasesTitle: "場面ごとの使い方",
    useCasesBody:
      "忘年会、飲み会、打ち合わせなど、よくある集まりの候補日を入れた状態で始められます。日付は作成画面で変えられます。",
    useCasesAll: "すべての場面を見る",
    footerTimeDiff: "都市ごとの時差",
    footerUseCases: "場面ごとの使い方",
    footerCompare: "ツールの比較",
    footerPlanner: "時差計算",
    footerBlog: "ブログ",
    footer: "© 2026 あうとき (Autoki)",
    preview: {
      title: "定例ミーティング",
      when: "9/10–9/12 · 9:00–18:00",
      overlap: "3名が 9/11 14:00 に参加可能",
    },
  },
  usage: {
    events: "これまでに{count}件の予定づくりに使われています",
    answers: "これまでに{count}人が回答しています",
  },
  demo: {
    badge: "デモ",
    lead: "サンプルの集まりです。招待された人と同じ回答画面です。",
    savedNote: "回答は保存されません。イベントも作られません。",
    answeredBy: "{names}がすでに回答しています。",
    stepsTitle: "デモの流れ",
    steps: [
      "名前を入れる",
      "空いている時間をタップする",
      "送信すると、結果がすぐ表示される",
    ],
    resultsLead: "あなたの回答を含めた集計です。",
    edit: "回答をやり直す",
    cta: "本番のイベントを作る",
    ctaHint: "この集まりの候補日が入った作成画面が開きます。",
  },
  guide: {
    create: {
      title: "作成の流れ",
      steps: [
        "イベント名を入れる。候補日はすでに入っています",
        "時刻はあなたのタイムゾーンのまま",
        "作成後、結果リンクを必ず保存する",
      ],
      emptyDays: "イベント名を入れる。出したい日を選ぶと、その日が候補になります",
    },
    createFixed: {
      title: "出欠の作り方",
      steps: [
        "イベント名を入れる。日時はすでに入っています",
        "時刻はあなたのタイムゾーンのまま",
        "作成後、結果リンクを必ず保存する",
      ],
    },
    share: {
      title: "リンクの使い方",
      steps: [
        "このURLを参加者に送る",
        "結果ページは、作成した人だけが開けます",
        "回答が集まったら結果を開き、重なる時間を確定する",
      ],
    },
    shareFixed: {
      title: "リンクの使い方",
      steps: [
        "このURLを参加者に送る",
        "結果ページは、作成した人だけが開けます",
        "回答が集まったら結果ページで、誰が参加するか確認する",
      ],
    },
    answer: {
      title: "回答のしかた",
      steps: [
        "表示名を入れる。タイムゾーンはそのままで大丈夫",
        "灰色のマスをタップ（行ける → たぶん → 不可）。灰色のままでも送れます",
        "緑のボタンで送信",
      ],
    },
    answerNoMaybe: {
      title: "回答のしかた",
      steps: [
        "表示名とタイムゾーンを確認",
        "灰色の未回答をタップして「行ける / 不可」にする。付けないマスは未回答のまま送れます",
        "送信後、同じブラウザなら「回答済み・変更する」から直せます",
      ],
    },
    results: {
      title: "結果の見方",
      steps: [
        "タイムゾーンを切り替えて現地時間で確認",
        "ヒートマップの枠線は、全員が○の時間",
        "重なる時間を確定し、リンクを送ってカレンダーに入れる",
      ],
    },
    edit: {
      title: "設定の直し方",
      steps: [
        "日付・時間帯・枠の長さは、回答の前でも後でも直せます。送ったURLはそのままです。",
        "外れる回答は、保存前に確認してから隠れます。データは残るので、時間を戻せばまた出ます。",
      ],
    },
  },
  create: {
    title: "イベントを作成",
    subtitle: "候補日を入れて、空き時間を集めるリンクを作ります",
    subtitleFixed: "日時を入れて、参加・不参加・未定を集めるリンクを作ります",
    form: {
      titleLabel: "イベント名",
      titlePlaceholder: "例: プロジェクト定例ミーティング",
      candidateReadyHint:
        "候補日は {period} です。名前を入れたら、そのまま作成できます。変えるときだけ日付を開いてください。",
      timezoneLabel: "タイムゾーン",
      timezoneSummary: "時刻は{zone}（あなたのタイムゾーン）です",
      timezoneChange: "変更する",
      timezoneClose: "閉じる",
      timezoneHint: "同じ地域ならそのままで大丈夫。海外の人がいるときだけ変更してください。",
      intentSchedule: "日程を調整する",
      intentFixed: "日時を決めて出欠を聞く",
      intentScheduleHint: "候補日から、重なる時間を集めます。",
      intentFixedHint: "日時は決まっています。参加できるかだけ聞きます。",
      fixedDate: "日付",
      fixedStart: "開始",
      fixedEnd: "終了",
      addFixed: "別の日時を追加",
      removeFixed: "この日時を外す",
      dateModeLabel: "候補の選び方",
      dateModeRange: "期間で指定",
      dateModeSpecific: "日付を個別に選択",
      dateModeDatetimes: "日時を個別に追加",
      dateModeRangeNote: "変えるときだけ日付を開いてください。",
      dateModeRangeNoteEdit:
        "{start}〜{end}が選ばれています。変えるときだけ日付を開いてください。",
      rangeExcludeGroup: "期間の中の日",
      rangeExcludeHint: "外す日をタップします。もう一度タップすると戻ります。",
      rangeExcludeCount: "{total}日中{kept}日",
      rangeExclude: "{day}を外す",
      rangeRestore: "{day}を戻す",
      dateModeSpecificNote: "出したい日をタップしてください。緑になった日が候補です。",
      dateModeDatetimesNote: "上の日付と時刻が候補になります。別の日時は「追加」で足せます。",
      rangeStart: "開始日",
      rangeEnd: "終了日",
      specificDays: "候補日（複数選択可）",
      datetimesLabel: "候補日時（{zone}）",
      datetimeDate: "日付",
      datetimeTime: "時刻",
      addDatetime: "追加",
      removeDatetime: "削除",
      emptyDatetimes: "この日時で作成します。",
      slotDuration: "1枠の長さ",
      durationMinutes: "{count}分",
      timeWindow: "時間帯（{zone}）",
      timeStart: "開始",
      timeEnd: "終了",
      allowMaybeLabel: "『たぶん』で答えられるようにする",
      allowMaybeHint: "オフにすると、行けるか不可かだけになります。決まりやすくなります。",
      allowMaybeConfirm: "これまでの『たぶん』は残ります。新しく『たぶん』は付けられません。",
      allowMaybeTurnOff: "オフにする",
      allowMaybeCancel: "キャンセル",
      submit: "イベントを作成",
      submitting: "作成中…",
      previewLead: "送信すると、この候補が作られます",
      previewLeadFixed: "送信すると、この日時で出欠を聞きます",
      previewCount: "{days}日・{count}枠",
      previewMoreDays: "ほか{count}日",
      previewMoreTimes: "ほか{count}枠",
      previewEmpty: "日付と時間を選ぶと、ここに候補の一覧が出ます。",
      previewEmptyFixed: "日付と時間を選ぶと、ここに出欠の日時が出ます。",
    },
    edit: {
      title: "設定を直す",
      subtitle: "共有リンクはそのままです。新しいイベントは作りません。",
      unlocked: "まだ回答がないので、作成したときの設定をすべて直せます。",
      locked:
        "回答が届いています。日付・時間帯・枠の長さも直せます。表示が外れる回答は、保存前に確認します。",
      lockedFixed: "回答が届いているので、タイトル以外は変えられません。",
      resetHint:
        "日付・時間帯・枠の長さを変えて保存すると、このページで足したり外したりした候補はいったん戻ります。",
      openCandidates: "候補日時を追加・削除",
      backToResults: "結果ページへ戻る",
      save: "この内容で保存",
      saveTitle: "タイトルを保存",
      saving: "保存中…",
      previewLead: "保存すると、この候補になります",
      previewCurrent: "いま参加者に見えている候補",
      confirmedCleared: "確定していた時間は新しい候補に含まれないため、解除しました。",
      hideAnswersConfirm:
        "{people}人・{slots}枠の回答は表示されなくなります。データは残るので、時間を戻せばまた出ます。",
      hideAnswersSave: "このまま保存",
      hideAnswersCancel: "キャンセル",
    },
    quickStart: "用途から始める",
    quickStartHint: "選ぶと、日程調整の候補日と時間が入ります。",
    quickStartHintFixed: "選ぶと、出欠の日付と時間が入ります。",
    prefill: "{zone} を主催者のタイムゾーンに設定しました。",
    prefillWith:
      "{zone} を主催者のタイムゾーンに設定しました。{guest} の参加者は、共有リンクを開いて自分の現地時間で回答できます。",
    templateHint: "使い方ページの候補日と時間を入れています。日付も時間も、このまま変えてから作れます。",
    draftRestored: "入力途中の内容を復元しました",
    draftStartOver: "最初から入力する",
    success: {
      title: "イベントを作成しました",
      shareLabel: "共有リンク（参加者用）",
      resultsLabel: "結果ページ（主催者用）",
      saveResultsWarning:
        "結果ページのURLには秘密キーが含まれます。ブックマークするかコピーして必ず保存してください。",
      copy: "コピー",
      copied: "コピーしました",
      shareOnLine: "LINEで送る",
      shareOnX: "Xで送る",
      shareNative: "その他で共有",
      shareText:
        "「{title}」の日程調整です。空いている時間に印をつけてもらえると助かります。アカウントは要りません。",
      shareTextPlain:
        "日程調整です。空いている時間に印をつけてもらえると助かります。アカウントは要りません。",
      shareTextFixed:
        "「{title}」の出欠です。参加・不参加・未定のどれかを教えてもらえると助かります。アカウントは要りません。",
      shareTextFixedPlain:
        "出欠の確認です。参加・不参加・未定のどれかを教えてもらえると助かります。アカウントは要りません。",
      inviteLabel: "招待メッセージ",
      inviteWithTitle:
        "「{title}」の日程調整です。空いている時間に印をつけてもらえると助かります。アカウントは要りません。\n{url}",
      invite:
        "日程調整です。空いている時間に印をつけてもらえると助かります。アカウントは要りません。\n{url}",
      inviteWithTitleFixed:
        "「{title}」の出欠です。参加・不参加・未定のどれかを教えてもらえると助かります。アカウントは要りません。\n{url}",
      inviteFixed:
        "出欠の確認です。参加・不参加・未定のどれかを教えてもらえると助かります。アカウントは要りません。\n{url}",
      copyInvite: "文面をコピー",
      openShare: "共有ページを開く",
      openResults: "結果を見る",
      savedTitle: "保存しました",
      editCandidates:
        "日付や時間を間違えたときは、新しいイベントを作らず「設定を直す」を使ってください。リンクはそのままです。",
      editSettings: "設定を直す",
      createAnother: "別のイベントを作成",
      saved: "保存しました。共有リンクはそのままです。",
    },
    errors: {
      titleRequired: "イベント名を入力してください",
      datesRequired: "候補日を指定してください",
      timeInvalid: "終了時間は開始時間より後にしてください",
      windowTooShort: "時間帯が1枠の長さより短いです",
      timesPassed: "今日の時間はすでに過ぎています",
      answersExist: "日付や時間帯を保存できませんでした。もう一度お試しください。",
      titleTooLong: "イベント名は200文字以内にしてください",
      tooMany: "候補が多すぎます。日付か時間帯を短くしてください。",
      rateLimited: "送信が多すぎます。少し待ってからもう一度お試しください。",
      generic: "作成に失敗しました。もう一度お試しください。",
    },
  },
  share: {
    loading: "読み込み中…",
    notFound: "イベントが見つかりません",
    title: "空き時間を選択",
    subtitle: "灰色は未回答です。タップで「行ける → たぶん → 不可」と切り替わります",
    subtitleNoMaybe: "灰色は未回答です。タップで「行ける → 不可」と切り替わります",
    nameLabel: "表示名",
    namePlaceholder: "例: 田中",
    timezoneLabel: "あなたのタイムゾーン",
    timezoneAutoHint: "現地時間で自動表示されます。いつでも切り替えられます。",
    selectedCount: "{count} 件回答中",
    selectedSummary: "行ける {yes} / たぶん {maybe} / 不可 {no} / 未回答 {unanswered}",
    selectedSummaryNoMaybe: "行ける {yes} / 不可 {no} / 未回答 {unanswered}",
    idleHint: "マスをタップして、名前を入れて送信",
    gridHint: "灰色は未回答です。{verb}で「{cycle}」",
    verbTap: "タップ",
    verbClick: "クリック",
    answerCycle: "行ける → たぶん → 不可",
    answerCycleNoMaybe: "行ける → 不可",
    submit: "回答を送信",
    submitting: "送信中…",
    updateSubmit: "回答を更新",
    alreadyAnswered: "このブラウザでは回答済みです。",
    alreadyAnsweredCta: "回答済み・変更する",
    yes: "行ける",
    maybe: "たぶん",
    no: "不可",
    unanswered: "未回答",
    legend: "凡例",
    success: {
      title: "回答を送信しました",
      description: "ご協力ありがとうございます。主催者が結果を確認します。",
      update: "回答を変更する",
    },
    errors: {
      nameRequired: "表示名を入力してください",
      nameTooLong: "表示名は80文字以内にしてください",
      slotsRequired: "少なくとも1つの時間帯を選んでください",
      maybeDisabled: "このイベントでは「たぶん」は選べません。",
      rateLimited: "送信が多すぎます。少し待ってからもう一度お試しください。",
      generic: "送信に失敗しました。もう一度お試しください。",
    },
    organizerTime: "主催者時間",
    yourTime: "あなたの時間",
    fixed: {
      lead: "この日時に参加できますか？",
      yes: "参加",
      no: "不参加",
      maybe: "未定",
      yourTime: "あなたの時間: {range}",
      needChoice: "参加、不参加、未定のどれかを選んでください。",
      submit: "出欠を送る",
    },
  },
  growth: {
    participantCta: "あなたも日程調整を作る（無料・登録不要）",
    footerBrand: "あうときで作成",
    participantWelcome:
      "回答おつかれさま。登録なし・約1分で、次の集まりを作れます。",
    participantWelcomeCopied:
      "回答した集まりの設定をコピーしました。タイトルも日時も、好きに変えられます。",
    organizerCopy: "この予定をもとに新しく作る",
    recentCopy: "前に作った予定から作る",
    recreateHint:
      "さっき作った『{title}』は、作り直さなくても直せます。共有したURLはそのままです。",
    recreateHintEdit: "直す",
    recreateHintClose: "閉じる",
    recreateConfirm:
      "『{title}』は、さっき作った予定と同じ名前です。前のを直せば、共有したURLはそのままです。",
    recreateConfirmEdit: "前のイベントを直す",
    recreateConfirmNew: "新しく作る",
    afterSubmit: {
      title: "あなたが幹事のときも、登録なし・無料ですぐ作れます",
      cta: "無料で作る（登録不要・約1分）",
    },
  },
  results: {
    loading: "読み込み中…",
    unauthorized: "結果を表示する権限がありません",
    notFound: "イベントが見つかりません",
    title: "集計結果",
    subtitle: "○=1、たぶん=0.5 で重なりを集計しています",
    subtitleYesOnly: "○だけで重なりを集計しています",
    responses: "回答数",
    people: "名",
    bestSlots: "おすすめの時間帯",
    attendees: "参加可能",
    heatmap: "ヒートマップ",
    heatmapHint: "列が日付、行が時刻です。枠線は全員が○の時間です。",
    noResponses: "まだ回答がありません。共有リンクを送って回答を集めましょう。",
    noAnswersNudge: "まだ回答がありません。回答用リンクをグループに送りましょう",
    shareLink: "共有リンク",
    copy: "コピー",
    copied: "コピーしました",
    slotCount: "スコア {count}（○{yes} / たぶん{maybe}）",
    slotCountYes: "スコア {count}（○{yes}）",
    timezoneLabel: "表示タイムゾーン",
    timezoneAutoHint: "現地時間で自動表示されます。いつでも切り替えられます。",
    personTable: "参加者ごとの回答",
    everyoneCanAttend: "全員参加可",
    everyoneMaybe: "たぶん含む",
    everyoneYes: "全員○",
    headcount: "（{count}人中{total}人）",
    untouchedCandidates: "まだ誰も答えていない候補: {times}",
    untouchedCandidatesCount: "まだ誰も答えていない候補が {count} 件あります",
    scrollHint: "横にスクロール",
    yesCount: "行ける",
    maybeCount: "たぶん",
    noCount: "不可",
    score: "スコア",
    unanswered: "未回答",
    editSettings: "設定を直す",
    jumpToCandidates: "候補を追加・削除",
    candidates: {
      title: "候補日時を追加・削除",
      hint: "同じリンクのまま、候補を足せます。あとから足した時間は、まだ更新していない人には未回答と出ます。期間や時間帯をまとめて変えるのは上の設定です。",
      date: "日付",
      time: "時刻",
      addSlot: "この時間を追加",
      addDay: "この日の時間帯をまとめて追加",
      addDayHint: "作成時と同じ {start}–{end}、{duration}分（{zone}）です。",
      remove: "外す",
      confirmRemove: "この時間の回答だけ消して外します。ほかの時間の回答はそのままです。",
      confirmRemoveYes: "外す",
      cancel: "キャンセル",
      confirmedLocked: "確定した時間は外せません。先に確定を解除してください。",
      failed: "候補を更新できませんでした。もう一度お試しください。",
      lastSlot: "最後の候補は外せません。",
      invalid: "その日時は追加できません。",
      exists: "その候補はすでにあります。",
      pending: "更新しています…",
      unansweredCount: "未回答 {count}",
    },
    attendance: {
      yes: "参加",
      no: "不参加",
      maybe: "未定",
      empty: "まだいません",
    },
  },
  calendar: {
    addGoogle: "Googleカレンダーに追加",
    downloadIcs: "カレンダーに追加 (.ics)",
    confirm: "この時間で確定",
    confirming: "確定しています…",
    confirmChange: "この時間に変更",
    confirmed: "確定",
    confirmedState: "確定済み",
    confirmedTitle: "確定した日程",
    clear: "確定を解除",
    confirmFailed: "確定できませんでした。もう一度お試しください。",
    awaitingOrganizer: "主催者が日程を確定すると、カレンダーに追加できます。",
    nextTitle: "いちばん重なる時間",
    nextHint:
      "確定すると、LINEに貼れる文面が出ます。開いた人の画面の先頭に、この時間とカレンダー追加が出ます。メールは送りません。",
    otherTimes: "ほかの時間を見る",
    stickyLabel: "いちばん重なる時間",
    listHint: "別の時間にするときは、その行の「この時間で確定」を押してください。",
    confirmedListHint:
      "確定した時間はページ上部に出ています。変えたいときは、別の行の「この時間に変更」を押してください。",
    tellTitle: "参加者に知らせる",
    tellHint:
      "この文面を送ると、開いた人の画面の先頭に確定した時間が出ます。あうときはメールを送りません。",
    calendarTitle: "カレンダーに入れる",
    decidedShareText: "「{title}」は {when} に決まりました。",
    decidedShareTextPlain: "日程は {when} に決まりました。",
    decidedInviteWithTitle: "「{title}」は決まりました。\n{when}\n{url}",
    decidedInvite: "日程が決まりました。\n{when}\n{url}",
    decidedInviteLabel: "送る文面",
  },
  datePicker: {
    prevMonth: "前の月",
    nextMonth: "次の月",
    dialogLabel: "日付を選択",
    rangeDialogLabel: "期間を選択",
    rangeHint: "この期間は選ばれています。変えるときだけ、開始日の次に終了日をタップします。",
    rangePending: "終了日をタップしてください。この日だけなら「決定」。閉じると前の期間のままです。",
    chooseEnd: "終了日を選択",
    done: "決定",
    close: "閉じる",
    today: "今日",
  },
  weeks: {
    prev: "前の週",
    next: "次の週",
    jump: "週を選ぶ",
    position: "{current} / {total}",
    hint: "1週間ずつ表示しています。前後の週か日付で移動できます",
    show: "この週を表示",
  },
  common: {
    language: "言語",
    ja: "日本語",
    en: "English",
    ko: "한국어",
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
    timeDiffShort: "Time diff",
  },
  landing: {
    badge: "Simple group scheduling",
    title: "Collect everyone's free times",
    titleHighlight: "and pick a date fast",
    description: "Share a few dates and see when they overlap.",
    timezoneNote: "Works across time zones too. People abroad answer in their own local time.",
    heroNote: "No account · Free · Works across time zones",
    heroUsage: "{events} events · {answers} answers so far",
    heroChips: "Use cases",
    heroChipsHint: "Dates included",
    cta: "Start for free",
    ctaSecondary: "See how it works",
    tryAnswer: "Try the answer screen",
    seasonal: {
      kicker: "Holiday or office party",
      title: "December Friday evenings are already filled in",
      body: "One tap and you start collecting who's free.",
      cta: "Start with these evenings",
    },
    seasonalNewYear: {
      kicker: "New Year party",
      title: "January Friday evenings are already filled in",
      body: "One tap and you start collecting who's free.",
      cta: "Start with these evenings",
    },
    quickStart: "Start from a use case",
    quickStartHint: "Opens the form with dates and hours filled in.",
    features: {
      title: "What you can do",
      share: {
        title: "Collect free times",
        description: "Send one link. People mark when they're free. Nobody has to sign up.",
      },
      timezone: {
        title: "Works across time zones too",
        description: "Each person sees the times in their own local time, and can switch the zone.",
      },
      overlap: {
        title: "Pick a date fast",
        description: "The overlap is easy to see, so you can choose the time that works.",
      },
    },
    steps: {
      title: "Three steps",
      step1: "Name the event and add the dates",
      step2: "Send the link and collect free times",
      step3: "Pick the date that works",
    },
    timeDiffTitle: "Time difference by city",
    timeDiffBody:
      "Handy when someone is abroad. Tokyo and New York, London and Singapore, and other pairs — the current gap, daylight saving, and hours a meeting can overlap.",
    timeDiffAll: "Browse every city pair",
    useCasesTitle: "Start from the kind of plan",
    useCasesBody:
      "A team meeting, a holiday party, a trip — open the form with dates and hours already filled in. Change them before you share.",
    useCasesAll: "See every plan",
    footerTimeDiff: "Time difference by city",
    footerUseCases: "Scheduling guides",
    footerCompare: "Alternatives",
    footerPlanner: "Meeting planner",
    footerBlog: "Blog",
    footer: "© 2026 Autoki",
    preview: {
      title: "Weekly sync",
      when: "Sep 10–12 · 9:00–18:00",
      overlap: "3 people can make Sep 11 at 2:00 p.m.",
    },
  },
  usage: {
    events: "Used to plan {count} events so far.",
    answers: "{count} people have answered so far.",
  },
  demo: {
    badge: "Demo",
    lead: "A sample gathering, on the same screen guests use.",
    savedNote: "Nothing is saved, and no event is created.",
    answeredBy: "{names} have already answered.",
    stepsTitle: "Try it",
    steps: [
      "Enter your name",
      "Tap the times you can make",
      "Submit to see results right away",
    ],
    resultsLead: "These results include your answer.",
    edit: "Change my answer",
    cta: "Create a real event",
    ctaHint: "Opens the create form with these dates filled in.",
  },
  guide: {
    create: {
      title: "How to create",
      steps: [
        "Add a title. Dates are already filled in",
        "Times stay in your time zone",
        "After creating, save the results link",
      ],
      emptyDays: "Add a title. Pick the days you want to offer",
    },
    createFixed: {
      title: "How to ask who can attend",
      steps: [
        "Add a title. A date and time are already filled in",
        "Times stay in your time zone",
        "After creating, save the results link",
      ],
    },
    share: {
      title: "Share these links",
      steps: [
        "Send this URL to participants",
        "Only the organizer can open the results page",
        "When answers come in, open results and confirm the time",
      ],
    },
    shareFixed: {
      title: "Share these links",
      steps: [
        "Send this URL to participants",
        "Only the organizer can open the results page",
        "When answers come in, open results and see who's attending",
      ],
    },
    answer: {
      title: "How to answer",
      steps: [
        "Enter your name. The timezone can stay",
        "Tap grey slots: Yes → Maybe → No. Grey ones can stay",
        "Send it with the green button",
      ],
    },
    answerNoMaybe: {
      title: "How to answer",
      steps: [
        "Enter your name and check your timezone",
        "Grey slots are unanswered. Tap Yes → No. You can submit with some still grey",
        "On this browser you can reopen “Answered · edit” later",
      ],
    },
    results: {
      title: "How to read results",
      steps: [
        "Switch timezone to view local times",
        "Outlined cells are times everyone answered yes",
        "Confirm the time that works, then send the link and add it to a calendar",
      ],
    },
    edit: {
      title: "How to fix settings",
      steps: [
        "Dates, hours, and slot length can change before or after answers. The shared URL stays.",
        "Answers that no longer fit are hidden after you confirm. The data stays, and it comes back if you restore that time.",
      ],
    },
  },
  create: {
    title: "Create event",
    subtitle: "Add the dates and get a link to collect free times",
    subtitleFixed: "Add the date and time, then share a link for going, not going, or undecided",
    form: {
      titleLabel: "Event title",
      titlePlaceholder: "e.g. Weekly project sync",
      candidateReadyHint:
        "Candidate dates {period} are set. Enter a title to create. Open a date only to change it.",
      timezoneLabel: "Time zone",
      timezoneSummary: "Times use {zone}, your time zone",
      timezoneChange: "Change",
      timezoneClose: "Hide",
      timezoneHint: "Leave this if everyone is in the same time zone. Change it only when someone is abroad.",
      intentSchedule: "Find a time",
      intentFixed: "Ask who can attend",
      intentScheduleHint: "Collect the times that overlap.",
      intentFixedHint: "The time is already set. Ask who can come.",
      fixedDate: "Date",
      fixedStart: "From",
      fixedEnd: "To",
      addFixed: "Add another date",
      removeFixed: "Remove this date",
      dateModeLabel: "How to pick candidates",
      dateModeRange: "Date range",
      dateModeSpecific: "Specific days",
      dateModeDatetimes: "Individual date-times",
      dateModeRangeNote: "Open a date only to change it.",
      dateModeRangeNoteEdit:
        "{start}–{end} is already selected. Open a date only to change it.",
      rangeExcludeGroup: "Days in this range",
      rangeExcludeHint: "Tap a day to leave it out. Tap it again to put it back.",
      rangeExcludeCount: "{kept} of {total} days",
      rangeExclude: "Leave out {day}",
      rangeRestore: "Put {day} back",
      dateModeSpecificNote: "Tap the days you want. Green days are included.",
      dateModeDatetimesNote: "The date and time above are included. Press Add for another.",
      rangeStart: "Start date",
      rangeEnd: "End date",
      specificDays: "Candidate days (multi-select)",
      datetimesLabel: "Date-times ({zone})",
      datetimeDate: "Date",
      datetimeTime: "Time",
      addDatetime: "Add",
      removeDatetime: "Remove",
      emptyDatetimes: "This date and time will be created.",
      slotDuration: "Slot length",
      durationMinutes: "{count} min",
      timeWindow: "Hours ({zone})",
      timeStart: "From",
      timeEnd: "To",
      allowMaybeLabel: "Allow Maybe answers",
      allowMaybeHint: "When off, people can only answer Yes or No, which makes it easier to pick a date.",
      allowMaybeConfirm: "Existing Maybe answers will stay. New Maybe answers can't be added.",
      allowMaybeTurnOff: "Turn off",
      allowMaybeCancel: "Cancel",
      submit: "Create event",
      submitting: "Creating…",
      previewLead: "This is the grid that will be created",
      previewLeadFixed: "Submitting asks who can attend these times",
      previewCount: "{days} days · {count} slots",
      previewMoreDays: "{count} more days",
      previewMoreTimes: "{count} more",
      previewEmpty: "Pick dates and hours to see the candidate list here.",
      previewEmptyFixed: "Pick a date and hours to see the attendance times here.",
    },
    edit: {
      title: "Edit settings",
      subtitle: "The share link stays the same. This does not create a new event.",
      unlocked: "Nobody has answered yet, so every setting from creation can change.",
      locked:
        "People have already answered. Dates, hours, and slot length can still change. You'll be asked before an answered time is hidden.",
      lockedFixed: "People have already answered, so only the title can change.",
      resetHint:
        "Saving a new date range, time window, or slot length clears times you added or removed on this page.",
      openCandidates: "Add or remove times",
      backToResults: "Back to results",
      save: "Save these settings",
      saveTitle: "Save title",
      saving: "Saving…",
      previewLead: "Saving will use this grid",
      previewCurrent: "Candidates people see now",
      confirmedCleared: "The confirmed time is no longer a candidate, so it was cleared.",
      hideAnswersConfirm:
        "{people} people, {slots} slots will be hidden. The answers stay saved and show again if you restore those times.",
      hideAnswersSave: "Save anyway",
      hideAnswersCancel: "Cancel",
    },
    quickStart: "Start from a use case",
    quickStartHint: "Choosing one fills in dates and hours.",
    quickStartHintFixed: "Choosing one fills in the date and hours for attendance.",
    prefill: "Organizer timezone set to {zone}.",
    prefillWith:
      "Organizer timezone set to {zone}. People in {guest} open the share link and answer in their own local time.",
    templateHint:
      "Dates and hours from the guide are filled in. Change anything, or create the event as it is.",
    draftRestored: "Restored what you had already filled in",
    draftStartOver: "Start over",
    success: {
      title: "Event created",
      shareLabel: "Share link (for invitees)",
      resultsLabel: "Results page (organizer)",
      saveResultsWarning:
        "The results URL includes a secret key. Bookmark or copy it now.",
      copy: "Copy",
      copied: "Copied",
      shareOnLine: "Share on LINE",
      shareOnX: "Share on X",
      shareNative: "More ways to share",
      shareText: "When are you free for “{title}”? No account needed.",
      shareTextPlain: "When are you free? No account needed.",
      shareTextFixed:
        "Can you attend “{title}”? Reply going, not going, or undecided. No account needed.",
      shareTextFixedPlain:
        "Can you attend? Reply going, not going, or undecided. No account needed.",
      inviteLabel: "Invite message",
      inviteWithTitle: "When are you free for “{title}”? No account needed.\n{url}",
      invite: "When are you free? Mark the times that work. No account needed.\n{url}",
      inviteWithTitleFixed:
        "Can you attend “{title}”? Reply going, not going, or undecided. No account needed.\n{url}",
      inviteFixed:
        "Can you attend? Reply going, not going, or undecided. No account needed.\n{url}",
      copyInvite: "Copy message",
      openShare: "Open share page",
      openResults: "View results",
      savedTitle: "Saved",
      editCandidates:
        "If a date or time is wrong, use Edit settings instead of creating another event. The link stays the same.",
      editSettings: "Edit settings",
      createAnother: "Create another event",
      saved: "Saved. The share link is unchanged.",
    },
    errors: {
      titleRequired: "Please enter an event title",
      datesRequired: "Please select candidate dates",
      timeInvalid: "End time must be after start time",
      windowTooShort: "The time range is shorter than the slot length",
      timesPassed: "Today's times have already passed",
      answersExist: "Could not save the dates and hours. Please try again.",
      titleTooLong: "Event title must be 200 characters or fewer",
      tooMany: "Too many time slots. Shorten the dates or the time range.",
      rateLimited: "Too many requests. Please wait a moment and try again.",
      generic: "Failed to create event. Please try again.",
    },
  },
  share: {
    loading: "Loading…",
    notFound: "Event not found",
    title: "Pick your availability",
    subtitle: "Grey slots are unanswered. Tap to cycle Yes → Maybe → No",
    subtitleNoMaybe: "Grey slots are unanswered. Tap to cycle Yes → No",
    nameLabel: "Display name",
    namePlaceholder: "e.g. Alex",
    timezoneLabel: "Your timezone",
    timezoneAutoHint: "Shown in each viewer's local time. Switch anytime.",
    selectedCount: "{count} answered",
    selectedSummary: "Yes {yes} / Maybe {maybe} / No {no} / Unanswered {unanswered}",
    selectedSummaryNoMaybe: "Yes {yes} / No {no} / Unanswered {unanswered}",
    idleHint: "Tap a time, enter your name, then send",
    gridHint: "Grey means unanswered. {verb} for “{cycle}”.",
    verbTap: "Tap",
    verbClick: "Click",
    answerCycle: "Yes → Maybe → No",
    answerCycleNoMaybe: "Yes → No",
    submit: "Submit availability",
    submitting: "Submitting…",
    updateSubmit: "Update availability",
    alreadyAnswered: "You already answered in this browser.",
    alreadyAnsweredCta: "Answered · edit",
    yes: "Yes",
    maybe: "Maybe",
    no: "No",
    unanswered: "Unanswered",
    legend: "Legend",
    success: {
      title: "Availability submitted",
      description: "Thanks! The organizer will review responses.",
      update: "Update my response",
    },
    errors: {
      nameRequired: "Please enter your display name",
      nameTooLong: "Display name must be 80 characters or fewer",
      slotsRequired: "Please select at least one time slot",
      maybeDisabled: "Maybe is turned off for this event.",
      rateLimited: "Too many requests. Please wait a moment and try again.",
      generic: "Failed to submit. Please try again.",
    },
    organizerTime: "Organizer time",
    yourTime: "Your time",
    fixed: {
      lead: "Can you attend?",
      yes: "Going",
      no: "Not going",
      maybe: "Undecided",
      yourTime: "Your time: {range}",
      needChoice: "Choose going, not going, or undecided.",
      submit: "Send attendance",
    },
  },
  growth: {
    participantCta: "Create your own poll — free, no sign-up",
    footerBrand: "Made with Autoki",
    participantWelcome:
      "Nice work answering. No sign-up — about a minute to create the next gathering.",
    participantWelcomeCopied:
      "Settings were copied from the event you answered. Change anything you like.",
    organizerCopy: "Create a new one from this",
    recentCopy: "Create from a previous event",
    recreateHint:
      "You made “{title}” a moment ago. You can fix it without starting over. The link you shared stays the same.",
    recreateHintEdit: "Fix it",
    recreateHintClose: "Close",
    recreateConfirm:
      "“{title}” matches an event you just made. Fixing that one keeps the shared link.",
    recreateConfirmEdit: "Fix the previous event",
    recreateConfirmNew: "Create a new one",
    afterSubmit: {
      title: "When you host, make one free — no sign-up.",
      cta: "Create one free — no sign-up, ~1 min",
    },
  },
  results: {
    loading: "Loading…",
    unauthorized: "You do not have permission to view results",
    notFound: "Event not found",
    title: "Results",
    subtitle: "Overlap is scored Yes = 1 and Maybe = 0.5",
    subtitleYesOnly: "Overlap is scored from Yes only",
    responses: "Responses",
    people: " people",
    bestSlots: "Best times",
    attendees: "Can make it",
    heatmap: "Heatmap",
    heatmapHint: "Columns are days, rows are times. The outline marks times everyone answered yes.",
    noResponses: "No responses yet. Share the link to collect availability.",
    noAnswersNudge: "No answers yet. Send the answer link to the group.",
    shareLink: "Share link",
    copy: "Copy",
    copied: "Copied",
    slotCount: "Score {count} (Yes {yes} / Maybe {maybe})",
    slotCountYes: "Score {count} (Yes {yes})",
    timezoneLabel: "Show times in",
    timezoneAutoHint: "Shown in each viewer's local time. Switch anytime.",
    personTable: "Answers by person",
    everyoneCanAttend: "Everyone can attend",
    everyoneMaybe: "Includes maybe",
    everyoneYes: "Everyone yes",
    headcount: " ({count} of {total})",
    untouchedCandidates: "No one has answered yet: {times}",
    untouchedCandidatesCount: "{count} times still have no yes, maybe, or no",
    scrollHint: "Scroll sideways",
    yesCount: "Yes",
    maybeCount: "Maybe",
    noCount: "No",
    score: "Score",
    unanswered: "Unanswered",
    editSettings: "Edit settings",
    jumpToCandidates: "Add or remove times",
    candidates: {
      title: "Add or remove times",
      hint: "Add times on this same link. People who already answered see a new time as unanswered until they update. Change the date range or hours in the settings above.",
      date: "Date",
      time: "Time",
      addSlot: "Add this time",
      addDay: "Add this day's hours",
      addDayHint: "Same {start}–{end}, {duration} min slots ({zone}) as when this event was created.",
      remove: "Remove",
      confirmRemove: "Remove this time and delete only its answers? Other answers stay.",
      confirmRemoveYes: "Remove",
      cancel: "Cancel",
      confirmedLocked: "This time is confirmed. Clear the confirmation before removing it.",
      failed: "Could not update the candidates. Please try again.",
      lastSlot: "The last candidate has to stay.",
      invalid: "That date and time cannot be added.",
      exists: "That candidate is already on the event.",
      pending: "Updating…",
      unansweredCount: "{count} unanswered",
    },
    attendance: {
      yes: "Going",
      no: "Not going",
      maybe: "Undecided",
      empty: "No one yet",
    },
  },
  calendar: {
    addGoogle: "Add to Google Calendar",
    downloadIcs: "Add to calendar (.ics)",
    confirm: "Confirm this time",
    confirming: "Confirming…",
    confirmChange: "Change to this time",
    confirmed: "Confirmed",
    confirmedState: "Confirmed",
    confirmedTitle: "Confirmed time",
    clear: "Clear confirmation",
    confirmFailed: "Could not confirm this time. Please try again.",
    awaitingOrganizer: "You can add this to your calendar once the organizer confirms a time.",
    nextTitle: "Best overlap",
    nextHint:
      "Confirming gives you a short message to paste into a chat. Opening it shows this time and add-to-calendar at the top. Autoki does not send email.",
    otherTimes: "See the other times",
    stickyLabel: "Best overlap",
    listHint: "To pick a different time, press Confirm this time on that row.",
    confirmedListHint:
      "The confirmed time is at the top of this page. Press Change to this time on another row.",
    tellTitle: "Tell participants",
    tellHint:
      "Anyone who opens the link sees this time at the top. Autoki does not send email.",
    calendarTitle: "Add it to your calendar",
    decidedShareText: "“{title}” is set for {when}.",
    decidedShareTextPlain: "The time is set for {when}.",
    decidedInviteWithTitle: "“{title}” is set.\n{when}\n{url}",
    decidedInvite: "The time is set.\n{when}\n{url}",
    decidedInviteLabel: "Message to send",
  },
  datePicker: {
    prevMonth: "Previous month",
    nextMonth: "Next month",
    dialogLabel: "Choose a date",
    rangeDialogLabel: "Choose a date range",
    rangeHint:
      "This range is already selected. To change it, tap the start date, then the end date.",
    rangePending:
      "Tap the end date. Done keeps this day only. Closing keeps the previous range.",
    chooseEnd: "Choose the end date",
    done: "Done",
    close: "Close",
    today: "Today",
  },
  weeks: {
    prev: "Previous week",
    next: "Next week",
    jump: "Choose a week",
    position: "{current} / {total}",
    hint: "Showing one week. Move with the buttons or the date list.",
    show: "Show this week",
  },
  common: {
    language: "Language",
    ja: "日本語",
    en: "English",
    ko: "한국어",
    hour: "h",
  },
} satisfies Messages;

export function getMessages(locale: Locale): Messages {
  if (locale === "en") return en;
  if (locale === "ko") return ko;
  return ja;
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
