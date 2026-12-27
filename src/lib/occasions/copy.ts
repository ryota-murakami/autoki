import type { Locale } from "@/lib/i18n/messages";
import { koIndex, koPages } from "@/lib/occasions/copy-ko";
import type { OccasionPageCopy } from "@/lib/occasions/types";

const jaIndex: OccasionPageCopy = {
  htmlTitle: "場面ごとの使い方 — 忘年会・飲み会・会議｜あうとき",
  description:
    "忘年会、クリスマス会、帰省中の集まり、飲み会、同窓会など、よくある集まりの候補日を入れた状態で日程調整を始められます。登録不要、無料。",
  h1: "場面ごとの使い方",
  lead: "候補日の入れ方で迷ったら、近い集まりから始めてください。日付と時間は入っています。違う週なら、作成画面で直せます。",
  pickHeading: "候補日の置き方",
  pick: "平日の夜の集まりは金曜を中心に3〜4日。会議は次の平日の日中。旅行は週末。一度に出しすぎると返事が遅れるので、まずは数日で十分です。",
  deadlineHeading: "返事の期限",
  deadline:
    "あうときは催促の通知を送りません。送るメッセージに「○日までに入れてください」と書いておくと、店の予約や会議室の確保に間に合います。",
  sampleHeading: "送るときの文面",
  sample:
    "日程調整です。空いている時間に印をつけてもらえると助かります。行ける・たぶん・不可の3つです。アカウントは要りません。\n（ここにリンク）\n○日までに入れてもらえると決めやすいです。",
  copyLabel: "文面をコピー",
  copiedLabel: "コピーしました",
  faqHeading: "よくある質問",
  faqs: [
    {
      question: "登録は必要ですか？",
      answer:
        "不要です。作る人も答える人も、アカウントなしで使えます。料金もかかりません。",
    },
    {
      question: "LINEやメールは自動で送られますか？",
      answer:
        "送られません。作成後に出るリンクを、自分でLINEやメールやグループチャットに貼ってください。",
    },
    {
      question: "候補日はあとから変えられますか？",
      answer:
        "作成する前なら、入っている日付も時間も自由に変えられます。作成したあとは、結果ページから候補日時を足せます。いらない候補も外せます。",
    },
  ],
  cta: "空の状態で作る",
  relatedHeading: "場面を選ぶ",
};

const enIndex: OccasionPageCopy = {
  htmlTitle: "Group scheduling for real plans — meetings, parties, trips | Autoki",
  description:
    "Start a free availability poll with dates filled in for a team meeting, holiday party, Friendsgiving, game night, or trip. No signup.",
  h1: "Scheduling pages for common plans",
  lead: "Pick the plan that is closest to yours. The create form opens with dates and hours already filled in. Change anything before you share the link.",
  pickHeading: "How many dates to offer",
  pick: "Three or four evenings is enough for a party. A meeting can use the next few weekdays. A trip only needs the upcoming weekends. A long list is harder to answer.",
  deadlineHeading: "Ask for a deadline",
  deadline:
    "Autoki does not send reminders. Put a date in the message you paste, so you can book the room or the table in time.",
  sampleHeading: "Message to paste",
  sample:
    "Can you mark when you're free? Yes, maybe, or no — no account needed.\n(paste the link)\nIf you can answer by Friday, I can book it.",
  copyLabel: "Copy message",
  copiedLabel: "Copied",
  faqHeading: "Questions",
  faqs: [
    {
      question: "Does anyone need an account?",
      answer: "No. Creating and answering are both free, and neither one asks you to sign up.",
    },
    {
      question: "Will Autoki email or text the group?",
      answer:
        "No. After you create the event, copy the link into Slack, email, or a group chat yourself.",
    },
    {
      question: "Can I change the dates that were filled in?",
      answer:
        "Yes. Before you create the event, change the filled-in dates and hours on the form. After it is created, add or remove candidate times on the results page (the link with the secret key).",
    },
  ],
  cta: "Start with a blank form",
  relatedHeading: "Choose a plan",
};

const pages: Record<string, { ja?: OccasionPageCopy; en?: OccasionPageCopy; ko?: OccasionPageCopy }> = {
  bonenkai: {
    ja: {
      htmlTitle: "忘年会の日程調整 — 登録不要・無料で空き時間を集める｜あうとき",
      description:
        "忘年会の候補日を共有して、参加できる夜を集めます。12月の金曜夜が入った状態で始められます。登録不要、無料。",
      h1: "忘年会の日程調整",
      lead: "店も二次会も、先に人が揃う日が決まらないと動きません。候補を3日ほど出して、空いている夜だけ印をつけてもらうやり方が早いです。",
      pickHeading: "候補日の選び方",
      pick: "12月1日〜20日の金曜夜が無難です。24日以降は予定が詰まりやすく、クリスマス当日は外した方が返事が揃います。終電を考えるなら21時台までにしておくと、不可が減ります。このページから作ると、その金曜の19:00–22:00が入っています。季節が過ぎているときは、次の金曜夜に差し替えてあります。",
      deadlineHeading: "返事の期限",
      deadline:
        "予約の電話は、候補のいちばん早い日の2週間前にはかけたいところです。メッセージに期限を書いてください。あうときから催促は飛びません。",
      sampleHeading: "LINEに貼る文面",
      sample:
        "忘年会の日程です。空いている時間に印をつけてもらえると助かります。アカウントは要りません。\n（ここにリンク）\n○日までに入れてもらえると、店を押さえられます。",
      copyLabel: "文面をコピー",
      copiedLabel: "コピーしました",
      faqHeading: "よくある質問",
      faqs: [
        {
          question: "忘年会の調整に登録は要りますか？",
          answer: "要りません。リンクを開いて、名前と空いている時間を入れるだけです。無料です。",
        },
        {
          question: "何人くらいまで使えますか？",
          answer:
            "人数の上限は設けていません。部署の飲み会でも、友人の少人数でも、同じリンクで答えが集まります。",
        },
        {
          question: "海外にいるメンバーがいます。",
          answer:
            "同じタイムゾーンの集まりが基本です。別の地域の人は、自分の現地時間のまま印をつけられます。",
        },
      ],
      cta: "この内容で作る",
      relatedHeading: "近い集まり",
    },
    en: {
      htmlTitle: "Holiday party scheduling — free availability poll, no signup | Autoki",
      description:
        "Collect when people are free for a holiday party or office party. December Friday evenings are filled in. Free, no account.",
      h1: "Holiday party scheduling",
      lead: "An office party stalls when nobody wants to pick the date. Offer a few December evenings and let people mark what is actually open.",
      pickHeading: "Dates that get answers",
      pick: "Friday evenings from December 1 to 20 work for most offices. The week of Christmas is harder, so it is left out of the template. This page fills 18:00–21:00 on those Fridays. Outside the season, it uses the next Friday evenings instead. Change the days if your party is a Thursday.",
      deadlineHeading: "Set a deadline in the message",
      deadline:
        "Autoki does not remind anyone. Ask for answers about two weeks before the earliest date, so you can still book a room or a table.",
      sampleHeading: "Message for Slack or email",
      sample:
        "Holiday party scheduling — please mark when you're free. No account needed.\n(paste the link)\nIf you can answer by Friday, I'll book the place.",
      copyLabel: "Copy message",
      copiedLabel: "Copied",
      faqHeading: "Questions",
      faqs: [
        {
          question: "Do people need to sign up to answer?",
          answer: "No. They open the link, type a name, and mark yes, maybe, or no. It is free.",
        },
        {
          question: "Is this only for offices?",
          answer:
            "No. The same form works for a friend group. The December evenings are just a starting point.",
        },
        {
          question: "What if someone is in another time zone?",
          answer:
            "Same time zone is the usual case. Someone elsewhere can still answer in their own local time.",
        },
      ],
      cta: "Start with this template",
      relatedHeading: "Related",
    },
  },
  christmas: {
    ja: {
      htmlTitle: "クリスマス会の日程調整 — 登録不要・無料で空き時間を集める｜あうとき",
      description:
        "クリスマス会やクリスマスパーティーの候補日を共有して、参加できる午後を集めます。12月前半の土日が入った状態で始められます。登録不要、無料。",
      h1: "クリスマス会の日程調整",
      lead: "友人のパーティーも、子ども会も、場所は先に日が決まらないと押さえられません。12月前半の土日を数日出し、空いている時間だけ印をつけてもらうやり方が早いです。",
      pickHeading: "候補日の選び方",
      pick: "12月1日〜20日の土曜と日曜、14:00–18:00を4日分入れています。この時期の土日は予定が先に埋まりやすいので、候補は早めに出した方が返事が揃います。24日と25日は家族の予定が先に入っていることが多いので、テンプレートには入れていません。職場の夜の会やサークルの夜なら、作成画面で開始を18時以降にずらしてください。季節が過ぎているときは、次の土日に差し替えてあります。",
      deadlineHeading: "返事の期限",
      deadline:
        "会場は、候補のいちばん早い日の2週間前には決めたいところです。メッセージに期限を書いてください。あうときから催促は飛びません。",
      sampleHeading: "LINEに貼る文面",
      sample:
        "クリスマス会の日程です。空いている時間に印をつけてもらえると助かります。アカウントは要りません。\n（ここにリンク）\n○日までに入れてもらえると場所を押さえられます。",
      copyLabel: "文面をコピー",
      copiedLabel: "コピーしました",
      faqHeading: "よくある質問",
      faqs: [
        {
          question: "プレゼント交換の予算もここで決められますか？",
          answer:
            "ここでは日程だけ集めます。予算や交換のやり方は、日が決まってから別のメッセージで決めてください。",
        },
        {
          question: "子ども会と大人の会を分けたいです。",
          answer:
            "イベントを二つ作って、リンクを別々に送ってください。ママ友の昼と職場の夜を一つの候補に混ぜると、どちら向けの会か分かりにくくなります。",
        },
        {
          question: "登録は必要ですか？",
          answer: "不要です。リンクを開いて、名前と空いている時間を入れるだけです。無料です。",
        },
      ],
      cta: "この内容で作る",
      relatedHeading: "近い集まり",
    },
  },
  kisei: {
    ja: {
      htmlTitle: "帰省中に地元の友達と会う日程調整 — 登録不要・無料｜あうとき",
      description:
        "年末年始やお盆の帰省中に、地元の友達と会う候補日を共有します。12月29日〜1月3日が入った状態で始められます。登録不要、無料。",
      h1: "帰省中に地元の友達と会う日程調整",
      lead: "帰省する日は人によって違います。地元に残っている人と、数日だけ戻る人を同じ候補に入れると、「その日はまだ実家にいない」で止まります。地元にいる日だけ出して、重なる時間を集めます。",
      pickHeading: "候補日の選び方",
      pick: "テンプレートは12月29日〜1月3日の18:00–21:00です。年末年始に地元へ戻る人が重なりやすい範囲として、この6日を入れています。全員の帰省日が分かっているなら、作成画面でその範囲に狭めてください。お盆に使うときは、8月13日〜16日ごろの、実際に地元にいる日へ入れ替えてください。季節から外れているときは、次の土日が入っています。",
      deadlineHeading: "返事の期限",
      deadline:
        "地元の店は、その週に入ってからでは埋まっていることがあります。帰省日が分かり始めたらリンクを流し、文面に期限を書いてください。あうときは催促を送りません。",
      sampleHeading: "LINEに貼る文面",
      sample:
        "帰省中に地元で集まれたらと思っています。地元にいる時間に印をつけてもらえると助かります。登録は不要です。\n（ここにリンク）\n○日までに入れてもらえると店を探せます。",
      copyLabel: "文面をコピー",
      copiedLabel: "コピーしました",
      faqHeading: "よくある質問",
      faqs: [
        {
          question: "地元にいる人と、帰省する人を分けた方がよいですか？",
          answer:
            "分けた方が読みやすいです。地元にいる人はほぼ全日に印がつき、帰省する人は数日だけになります。一つのリンクに混ぜると、どちらが来られないのか分かりにくくなります。帰省する人だけで作り、地元の人には決まった日をあとから伝えてもよいです。",
        },
        {
          question: "同窓会や、少人数の飲みとどう違いますか？",
          answer:
            "同窓会は学年やクラスなど、顔ぶれが先に決まっている会です。少人数の飲みは、いつものメンバーで店を押さえる会です。帰省中の集まりは、地元にいる日がばらばらなことが先にあります。クラス会として開くなら、同窓会・クラス会のページから土曜の午後で作れます。",
        },
        {
          question: "移動中でも答えられますか？",
          answer: "リンクを開けば答えられます。ログインはないので、電車の中のスマホからでも同じです。",
        },
      ],
      cta: "この内容で作る",
      relatedHeading: "近い集まり",
    },
  },
  shinnenkai: {
    ja: {
      // Title, description, and lead are replaced by withShinnenkaiSeason so February onward names the next January.
      htmlTitle: "新年会の日程調整 — 2027年はいつ？時期の目安｜登録不要・無料｜あうとき",
      description:
        "2027年の新年会はいつ頃か、時期の目安です。1月の金曜と土曜を候補にして、空いている夜を集めます。登録不要・無料。リンクを送るだけです。",
      h1: "新年会の日程調整",
      lead: "2027年の新年会はいつ頃がよいか、時期の目安を下にまとめました。年始は帰省と仕事始めが重なります。金曜と土曜を数日出すと、平日しか動けない人と週末に帰ってくる人の両方から返事が来やすくなります。",
      pickHeading: "候補日の選び方",
      pick: "このページから作ると、1月15日以降の金曜と土曜が4日まで、19:00–22:00で入ります。三が日と仕事始めの週は入っていません。1月から離れているときは、次の金曜と土曜の夜になります。日付は作成画面で変えられます。",
      deadlineHeading: "返事の期限",
      deadline:
        "仕事始めの週にリンクを流し、その週の金曜を期限にすると店がまだ空いています。催促メールは出ないので、文面に日付を書いてください。",
      sampleHeading: "LINEに貼る文面",
      sample:
        "新年会の候補です。空いている夜に印をお願いします。登録は不要です。\n（ここにリンク）\n○日までに入れてもらえると予約できます。",
      copyLabel: "文面をコピー",
      copiedLabel: "コピーしました",
      faqHeading: "よくある質問",
      faqs: [
        {
          question: "正月休み中でも答えられますか？",
          answer:
            "リンクを開けば答えられます。ログインはないので、旅行先のスマホからでも同じです。",
        },
        {
          question: "昼間の集まりにしたいです。",
          answer:
            "作成画面で開始と終了の時刻を変えてください。入っている19時は、夜の会向けの初期値です。",
        },
        {
          question: "費用はかかりますか？",
          answer: "かかりません。イベントを作るのも、参加者が答えるのも無料です。",
        },
      ],
      cta: "この内容で作る",
      relatedHeading: "近い集まり",
    },
    en: {
      htmlTitle: "New Year party scheduling — free availability poll, no signup | Autoki",
      description:
        "Collect when people are free for a New Year party. January Friday evenings are filled in. Free, no account.",
      h1: "New Year party scheduling",
      lead: "The first weeks of January fill up with travel and the first week back at work. Offer a few Friday evenings and let people mark what is open.",
      pickHeading: "Dates that get answers",
      pick: "Friday evenings from January 8 to 29 work for most groups. The first week of January is left out. This page fills 18:00–21:00 on those Fridays. Outside January, it uses the next Friday evenings instead.",
      deadlineHeading: "Set a deadline in the message",
      deadline:
        "Autoki does not remind anyone. Ask for answers about two weeks before the earliest date, so you can still book a room or a table.",
      sampleHeading: "Message for Slack or email",
      sample:
        "New Year party scheduling — please mark when you're free. No account needed.\n(paste the link)\nIf you can answer by Friday, I'll book the place.",
      copyLabel: "Copy message",
      copiedLabel: "Copied",
      faqHeading: "Questions",
      faqs: [
        {
          question: "Do people need to sign up to answer?",
          answer: "No. They open the link, type a name, and mark yes, maybe, or no. It is free.",
        },
        {
          question: "What if someone is in another time zone?",
          answer:
            "Each person sees the times in their own local time, and can switch the zone. The results page can switch too.",
        },
      ],
      cta: "Start with this template",
      relatedHeading: "Related",
    },
  },
  nomikai: {
    ja: {
      htmlTitle: "飲み会の日程調整 — 登録不要・無料で空き時間を集める｜あうとき",
      description:
        "飲み会の候補日を共有して、参加できる夜を集めます。次の平日夜が入った状態で始められます。登録不要、無料。",
      h1: "飲み会の日程調整",
      lead: "「いつ空いてる？」の往復を、リンク1本にまとめます。空いている時間に印がつけば、重なっている夜がそのまま見えます。",
      pickHeading: "候補日の選び方",
      pick: "次の平日を4日、19:00–22:00で出しています。金曜だけにしたいときや、二次会まで見たいときは作成画面で日付と終了時刻を変えてください。全日を出すと逆に答えにくくなります。",
      deadlineHeading: "返事の期限",
      deadline:
        "いちばん早い候補の3日前を期限にすると、ドタキャンの枠もまだ埋められます。あうときはリマインドを送らないので、文面に書いてください。",
      sampleHeading: "LINEに貼る文面",
      sample:
        "飲み会の日程です。行ける時間に印をつけてもらえると助かります。\n（ここにリンク）\n○日までに入れてもらえると店を取ります。",
      copyLabel: "文面をコピー",
      copiedLabel: "コピーしました",
      faqHeading: "よくある質問",
      faqs: [
        {
          question: "調整さんのように候補日だけ集められますか？",
          answer:
            "日付だけでなく、その日の何時なら行けるかまで印をつけられます。たぶん、という答えも残ります。",
        },
        {
          question: "幹事だけが結果を見られますか？",
          answer:
            "結果のページは、作成後に表示される秘密のリンクを持っている人だけが開けます。共有用のリンクとは別です。結果のURLは必ず控えてください。",
        },
        {
          question: "無料ですか？",
          answer: "無料です。登録もログインもありません。",
        },
      ],
      cta: "この内容で作る",
      relatedHeading: "近い集まり",
    },
  },
  kansogeikai: {
    ja: {
      htmlTitle: "歓送迎会の日程調整 — 登録不要・無料で空き時間を集める｜あうとき",
      description:
        "歓送迎会の候補日を共有して、送りと迎えの両方が参加できる夜を集めます。登録不要、無料。",
      h1: "歓送迎会の日程調整",
      lead: "送る人と迎える人で予定の埋まり方が違います。金曜の夜を数日出すと、どちらが欠けるかが先にわかります。",
      pickHeading: "候補日の選び方",
      pick: "異動の季節は3月13日〜4月17日の金曜夜にしています。19:00–22:00です。その時期から外れているときは、次の金曜夜が入っています。退職日が決まっているなら、その前の週に手で差し替えてください。",
      deadlineHeading: "返事の期限",
      deadline:
        "送られる人の最終出社に合わせるなら、2週間前には店を決めたいです。期限はメッセージに書いてください。自動の催促はありません。",
      sampleHeading: "送るときの文面",
      sample:
        "歓送迎会の候補日です。参加できる時間に印をお願いします。登録は不要です。\n（ここにリンク）\n○日までに入れてもらえると予約します。",
      copyLabel: "文面をコピー",
      copiedLabel: "コピーしました",
      faqHeading: "よくある質問",
      faqs: [
        {
          question: "送る会と迎える会を分けたいです。",
          answer:
            "イベントを二つ作って、リンクを別々に送ってください。一つのリンクに両方の日付を混ぜると、どちらの会か分かりにくくなります。",
        },
        {
          question: "部署の人数が多くても大丈夫ですか？",
          answer:
            "同じリンクで答えが集まります。人数の上限はありません。結果は重なりの多い時間から並びます。",
        },
        {
          question: "登録は必要ですか？",
          answer: "不要です。無料で使えます。",
        },
      ],
      cta: "この内容で作る",
      relatedHeading: "近い集まり",
    },
  },
  reunion: {
    ja: {
      // Title, description, and lead are replaced by withDosokaiSeason so the year follows the next 年末年始.
      htmlTitle:
        "同窓会・クラス会の日程調整 — 2027年の年末年始・正月・成人式はいつ？｜登録不要・無料｜あうとき",
      description:
        "2027年の年末年始や正月、成人式の同窓会はいつがよいかの目安です。帰省で地元にいる日と、成人の日の前の土日を候補にして、参加できる午後を集めます。登録不要、無料。",
      h1: "同窓会・クラス会の日程調整",
      lead: "2027年の年末年始や正月、成人式の同窓会はいつにするか、下にまとめました。帰省で人が揃う日と、二十歳のつどいの前後を候補にすると、遠方の人にも返事が来やすくなります。",
      pickHeading: "候補日の選び方",
      pick: "土曜の14:00–18:00を4週分入れています。遠方から来る人がいるなら、前泊が要る金曜の夜は作成画面で足してください。平日夜のクラス会なら、日付を平日に変えます。",
      deadlineHeading: "返事の期限",
      deadline:
        "会場は1か月前には抑えたいことが多いです。文面に期限を書き、そこまでに来た返事で一度仮決めすると動き出します。あうときから催促はしません。",
      sampleHeading: "LINEに貼る文面",
      sample:
        "同窓会の日程です。参加できる時間に印をつけてもらえると助かります。アカウントは要りません。\n（ここにリンク）\n○日を目安に入れてもらえると会場を探せます。",
      copyLabel: "文面をコピー",
      copiedLabel: "コピーしました",
      faqHeading: "よくある質問",
      faqs: [
        {
          question: "出欠だけ分かれば十分です。",
          answer:
            "各時間に「行ける / たぶん / 不可」がつきます。その日は全部行ける、という答え方もできます。",
        },
        {
          question: "クラスのグループLINEに流してよいですか？",
          answer:
            "よいです。リンクを知っている人が答えられます。結果を見るURLは別で、作成した人の画面に出ます。共有リンクと混ぜないでください。",
        },
        {
          question: "料金はかかりますか？",
          answer: "かかりません。",
        },
      ],
      cta: "この内容で作る",
      relatedHeading: "近い集まり",
    },
    en: {
      htmlTitle: "Reunion scheduling — find a time friends can meet | Autoki",
      description:
        "Collect when friends are free for a reunion. A few Friday and Saturday evenings are filled in. Free, no signup.",
      h1: "Reunion with friends",
      lead: "Group chats go quiet when the question is “when?”. Put up a few evenings and let people mark the ones they can actually do.",
      pickHeading: "Dates that get answers",
      pick: "The template uses the next four Friday and Saturday evenings, 18:00–22:00. Drop a day if the list feels long. If this is a daytime class reunion, change the hours before you create it.",
      deadlineHeading: "Name a deadline",
      deadline:
        "Autoki will not nudge anyone. Ask for answers a couple of weeks out if you need a reservation.",
      sampleHeading: "Message to paste",
      sample:
        "Trying to get everyone together. Mark when you're free — no account needed.\n(paste the link)\nI'll pick a date from whatever is in a couple of weeks from now.",
      copyLabel: "Copy message",
      copiedLabel: "Copied",
      faqHeading: "Questions",
      faqs: [
        {
          question: "Can people answer maybe?",
          answer: "Yes. Each time is yes, maybe, or no. Maybe counts as a half when the overlap is ranked.",
        },
        {
          question: "Who sees the results?",
          answer:
            "The results page is a separate link with a secret key, shown after you create the event. Save it. The link you send around is only for answering.",
        },
        {
          question: "Is there a fee?",
          answer: "No. No account either.",
        },
      ],
      cta: "Start with this template",
      relatedHeading: "Related",
    },
  },
  club: {
    ja: {
      htmlTitle: "サークル・部活の日程調整 — 登録不要・無料｜あうとき",
      description:
        "サークルや部活の練習日・会合の候補を共有して、集まれる夜を集めます。登録不要、無料。",
      h1: "サークル・部活の日程調整",
      lead: "週によってバイトや講義が違います。次の平日夜を出して、その週に来る人の重なりを見る方が、固定曜日の空振りが減ります。",
      pickHeading: "候補日の選び方",
      pick: "次の平日4日、19:00–21:00を入れています。毎回水曜なら、その曜日だけ残してください。午前の試合や合宿は、開始時刻を朝に変えます。",
      deadlineHeading: "返事の期限",
      deadline:
        "体育館や教室の抽選があるなら、その締切の前日をメッセージに書いてください。あうときは通知を出しません。",
      sampleHeading: "グループに貼る文面",
      sample:
        "次回の候補です。来られる時間に印をお願いします。登録は不要です。\n（ここにリンク）\n○日までに入れてもらえると場所を確保します。",
      copyLabel: "文面をコピー",
      copiedLabel: "コピーしました",
      faqHeading: "よくある質問",
      faqs: [
        {
          question: "毎週同じリンクを使えますか？",
          answer:
            "次の週は、新しいイベントを作ってリンクを送り直すと分かりやすいです。同じリンクに日を足すことも、結果ページからできます。",
        },
        {
          question: "顧問や保護者にも送ってよいですか？",
          answer: "よいです。リンクを開ければ答えられます。アカウントは要りません。",
        },
        {
          question: "無料ですか？",
          answer: "無料です。",
        },
      ],
      cta: "この内容で作る",
      relatedHeading: "近い集まり",
    },
    en: {
      htmlTitle: "Club meeting scheduler — volunteer shifts and meetups | Autoki",
      description:
        "Find a time for a club meeting or a volunteer shift. Weeknight hours are filled in. Free, no signup.",
      h1: "Club meeting or volunteer shift",
      lead: "A standing weeknight keeps missing the same people. Offer the next few evenings and see who can actually make one of them.",
      pickHeading: "Dates that get answers",
      pick: "The template is the next four weekdays, 18:00–20:00. For a Saturday morning volunteer shift, change the hours to the morning and switch the days before you create it. The form does not assume a weekly repeat.",
      deadlineHeading: "Put the deadline in the chat",
      deadline:
        "Autoki does not send reminders. If the venue or the shift lead needs a name by Thursday, say so in the message.",
      sampleHeading: "Message to paste",
      sample:
        "Which of these can you make? Mark yes, maybe, or no. No account needed.\n(paste the link)\nI'll lock it on Thursday evening.",
      copyLabel: "Copy message",
      copiedLabel: "Copied",
      faqHeading: "Questions",
      faqs: [
        {
          question: "Can I reuse the link every week?",
          answer:
            "A new week is clearer as a new event and a new link. You can also add dates to the same link from the results page.",
        },
        {
          question: "Does this assign shifts?",
          answer:
            "It collects when people are free and shows the overlap. It does not build a roster or send assignments.",
        },
        {
          question: "Is it free?",
          answer: "Yes. No account.",
        },
      ],
      cta: "Start with this template",
      relatedHeading: "Related",
    },
  },
  meeting: {
    ja: {
      htmlTitle: "打ち合わせ・会議の日程調整 — 登録不要・無料｜あうとき",
      description:
        "打ち合わせの候補日時を共有して、参加できる時間を集めます。次の平日の日中が入っています。登録不要、無料。",
      h1: "打ち合わせ・会議の日程調整",
      lead: "カレンダーを見ながらチャットで時刻を足し引きするより、候補を出して印をもらう方が短いです。重なった時間が結果に並びます。",
      pickHeading: "候補日の選び方",
      pick: "次の平日5日、10:00–17:00を入れています。1時間単位です。30分にしたいときや、午前だけにしたいときは作成画面で変えてください。社外の人には、夜の枠は最初から外した方が答えやすいです。",
      deadlineHeading: "返事の期限",
      deadline:
        "会議の前日の正午、のように期限を文面へ書いてください。あうときはリマインドを送りません。",
      sampleHeading: "Slackやメールに貼る文面",
      sample:
        "打ち合わせの候補です。参加できる時間に印をお願いします。アカウントは不要です。\n（ここにリンク）\n○日の正午までに入れてもらえると招待を出します。",
      copyLabel: "文面をコピー",
      copiedLabel: "コピーしました",
      faqHeading: "よくある質問",
      faqs: [
        {
          question: "カレンダーには書き込まれますか？",
          answer:
            "書き込まれません。重なった時間を見て、いつものカレンダーや会議室の予約は自分で行ってください。",
        },
        {
          question: "社外の人にも送ってよいですか？",
          answer:
            "よいです。リンクを開いて名前を入れるだけです。相手にアカウントは要りません。",
        },
        {
          question: "別の拠点の人がいます。",
          answer:
            "同じタイムゾーンどうしが基本です。違う地域の人は現地時間の表示で答えられます。",
        },
      ],
      cta: "この内容で作る",
      relatedHeading: "近い集まり",
    },
    en: {
      htmlTitle: "Team meeting scheduler — find a time without the thread | Autoki",
      description:
        "Collect when the team is free. The next weekday working hours are filled in. Free, no signup.",
      h1: "Team meeting scheduler",
      lead: "Stop adding “or 3?” to the thread. Offer the next few working days and let people mark the hours they can meet.",
      pickHeading: "Hours to offer",
      pick: "The template is the next five weekdays, 09:00–17:00, in one-hour blocks. Narrow it to a morning if a full day is too many cells to tap. Thirty-minute meetings can switch the slot length on the create form.",
      deadlineHeading: "Ask by a time",
      deadline:
        "Autoki does not email reminders. Write the deadline in Slack if you need the hold on the calendar tomorrow.",
      sampleHeading: "Message for Slack",
      sample:
        "Need a time for this. Please mark when you're free — no account.\n(paste the link)\nI'll send the invite once answers are in tomorrow.",
      copyLabel: "Copy message",
      copiedLabel: "Copied",
      faqHeading: "Questions",
      faqs: [
        {
          question: "Does this write to Google Calendar or Outlook?",
          answer:
            "No. It shows the overlap. You book the meeting on your own calendar after you pick a time.",
        },
        {
          question: "Can a client answer without an account?",
          answer: "Yes. They open the link and mark yes, maybe, or no.",
        },
        {
          question: "What about another office?",
          answer:
            "A group in one time zone is the main case. Someone in another zone can answer in their local time.",
        },
      ],
      cta: "Start with this template",
      relatedHeading: "Related",
    },
  },
  "online-nomikai": {
    ja: {
      htmlTitle: "オンライン飲み会の日程調整 — 登録不要・無料｜あうとき",
      description:
        "オンライン飲み会の候補を共有して、遅めに参加できる夜を集めます。金曜と土曜の21時台が入っています。登録不要、無料。",
      h1: "オンライン飲み会の日程調整",
      lead: "画面ごしだと、開始が遅い方が集まります。早い夕方を候補に入れると、不可だけが増えがちです。",
      pickHeading: "候補日の選び方",
      pick: "次の金曜と土曜、21:00–23:00を4枠入れています。平日のオンラインなら曜日を作成画面で足してください。食事の時間が要る会は、19時開始に戻すとよいです。",
      deadlineHeading: "返事の期限",
      deadline:
        "当日の昼を期限にすると、買うものと通話のURLをまだ共有できます。催促は自分で書いてください。あうときは通知しません。",
      sampleHeading: "チャットに貼る文面",
      sample:
        "オンライン飲み会の候補です。参加できる時間に印をお願いします。登録は不要です。\n（ここにリンク）\n○日の昼までに入れてもらえるとURLを流します。",
      copyLabel: "文面をコピー",
      copiedLabel: "コピーしました",
      faqHeading: "よくある質問",
      faqs: [
        {
          question: "ビデオ通話のURLも発行されますか？",
          answer:
            "されません。日程が決まってから、いつもの通話ツールのURLを自分で送ってください。",
        },
        {
          question: "地方と都市部で時間がずれます。",
          answer:
            "同じ国内でも、表示するタイムゾーンを参加者ごとに変えられます。印はそれぞれの現地時間です。",
        },
        {
          question: "無料ですか？",
          answer: "無料です。アカウントはありません。",
        },
      ],
      cta: "この内容で作る",
      relatedHeading: "近い集まり",
    },
  },
  family: {
    ja: {
      htmlTitle: "家族・親戚の集まりの日程調整 — 登録不要・無料｜あうとき",
      description:
        "家族や親戚の集まりの候補日を共有して、揃う午後を集めます。土曜の昼が入った状態で始められます。登録不要、無料。",
      h1: "家族・親戚の集まりの日程調整",
      lead: "親族のLINEは既読が揃いません。候補の土曜を出して、来られる時間だけ印をもらう方が、代表者の負担が小さいです。",
      pickHeading: "候補日の選び方",
      pick: "次の土曜を3日、11:00–16:00で入れています。昼食を挟む昼の集まり向けです。お盆や正月など時期が決まっているなら、その週の日付に差し替えてください。遠方の人の移動日も見たいときは、金曜を一日足します。",
      deadlineHeading: "返事の期限",
      deadline:
        "宿や帰省の切符がある人には、2週間前を期限に書くと親切です。あうときから催促の連絡は行きません。",
      sampleHeading: "送るときの文面",
      sample:
        "集まりの候補日です。来られる時間に印をつけてもらえると助かります。むずかしい操作はありません。\n（ここにリンク）\n○日までに入れてもらえると場所を決めます。",
      copyLabel: "文面をコピー",
      copiedLabel: "コピーしました",
      faqHeading: "よくある質問",
      faqs: [
        {
          question: "スマホが苦手な人でも答えられますか？",
          answer:
            "リンクを開いて、名前を入れ、時間をタップするだけです。アカウントの作成はありません。",
        },
        {
          question: "子供の予定も同じ表に入れられますか？",
          answer:
            "一人ずつ名前を入れて答えます。保護者が子供の分をまとめて答えることもできます。",
        },
        {
          question: "料金はかかりますか？",
          answer: "かかりません。",
        },
      ],
      cta: "この内容で作る",
      relatedHeading: "近い集まり",
    },
    en: {
      htmlTitle: "Family reunion scheduler — find a day everyone can travel | Autoki",
      description:
        "Collect when family can meet. Saturday midday hours are filled in. Free, no signup.",
      h1: "Family reunion scheduling",
      lead: "A family thread does not converge on a date by itself. Offer a few Saturdays and let people mark the afternoon they can travel.",
      pickHeading: "Dates that get answers",
      pick: "The template is the next three Saturdays, 11:00–16:00, which fits a lunch that runs into the afternoon. If the reunion is a holiday weekend, replace those dates on the create form. Add Friday when people need a travel day.",
      deadlineHeading: "Leave time for travel",
      deadline:
        "Ask for answers at least two weeks out if anyone is booking a flight or a room. Autoki does not send reminders, so put the date in the message.",
      sampleHeading: "Message to paste",
      sample:
        "Family get-together — please mark which of these you can make. No account needed.\n(paste the link)\nI'll confirm the place once we hear back by the 1st.",
      copyLabel: "Copy message",
      copiedLabel: "Copied",
      faqHeading: "Questions",
      faqs: [
        {
          question: "Can someone answer for a child?",
          answer:
            "Yes. Each response is just a name. A parent can submit for a kid, or the kid can answer on their own phone.",
        },
        {
          question: "Does this book the house or the restaurant?",
          answer: "No. It only shows when people overlap. You make the booking yourself.",
        },
        {
          question: "Is it free?",
          answer: "Yes. Nobody needs an account.",
        },
      ],
      cta: "Start with this template",
      relatedHeading: "Related",
    },
  },
  trip: {
    ja: {
      htmlTitle: "旅行の日程調整 — 登録不要・無料で休みを合わせる｜あうとき",
      description:
        "旅行の候補日を共有して、一緒に休める日を集めます。次の週末の日中が入っています。登録不要、無料。",
      h1: "旅行の日程調整",
      lead: "行き先より先に、同じ日に休めるかが分かります。週末を数回分出すと、平日しか休めない人がどこで外れるかも見えます。",
      pickHeading: "候補日の選び方",
      pick: "次の土曜と日曜を、合わせて4日、9:00–18:00で入れています。連休や有給を含む旅なら、その前後の平日を作成画面で足してください。泊まりがけの「どの時間帯に動けるか」までは、この表の範囲です。宿の空室そのものは分かりません。",
      deadlineHeading: "返事の期限",
      deadline:
        "切符や宿は、休みが揃ってから取るものです。候補の2週間前を期限に書いてください。あうときは予約の代行もしませんし、催促も送りません。",
      sampleHeading: "グループに貼る文面",
      sample:
        "旅行の候補日です。動ける時間に印をお願いします。登録は不要です。\n（ここにリンク）\n○日までに入れてもらえると宿を探します。",
      copyLabel: "文面をコピー",
      copiedLabel: "コピーしました",
      faqHeading: "よくある質問",
      faqs: [
        {
          question: "宿泊日と移動日を分けて聞けますか？",
          answer:
            "日付を足して、メッセージで「土曜は移動、日曜が本番」と書いてください。表の中にメモ欄はありません。",
        },
        {
          question: "海外旅行で時差があります。",
          answer:
            "参加者は自分の現地時間で印をつけられます。同じタイムゾーンのグループなら、そのままで問題ありません。",
        },
        {
          question: "無料ですか？",
          answer: "無料です。",
        },
      ],
      cta: "この内容で作る",
      relatedHeading: "近い集まり",
    },
    en: {
      htmlTitle: "Trip scheduling — find weekend days friends can travel | Autoki",
      description:
        "Collect which days friends can travel. The next two weekends are filled in. Free, no signup.",
      h1: "Trip with friends",
      lead: "The destination can wait. First find the days people can actually take. A couple of weekends is enough to see the overlap.",
      pickHeading: "Dates that get answers",
      pick: "The template is the next four weekend days, Saturday and Sunday, 09:00–18:00. Add a Friday or a Monday on the create form if the trip needs a long weekend. This does not check flights or hotels. It only shows who is free.",
      deadlineHeading: "Ask before fares jump",
      deadline:
        "Put a deadline in the message if you need to book. Autoki does not remind the group and does not book anything.",
      sampleHeading: "Message to paste",
      sample:
        "Which of these days can you travel? Mark what's free — no account needed.\n(paste the link)\nI'll look at places once we know the weekend.",
      copyLabel: "Copy message",
      copiedLabel: "Copied",
      faqHeading: "Questions",
      faqs: [
        {
          question: "Can we include a Friday travel day?",
          answer: "Yes. Add that date on the create form before you share the link.",
        },
        {
          question: "Does this find flights?",
          answer: "No. It collects free time. Booking stays with you.",
        },
        {
          question: "Someone lives in another time zone.",
          answer:
            "They can answer in their local time. A group in one zone does not have to think about that.",
        },
      ],
      cta: "Start with this template",
      relatedHeading: "Related",
    },
  },
  friendsgiving: {
    en: {
      htmlTitle: "Friendsgiving scheduler — find a time before Thanksgiving | Autoki",
      description:
        "Collect when friends are free for Friendsgiving. The Friday, Saturday, and Sunday before Thanksgiving are filled in. Free, no signup.",
      h1: "Friendsgiving scheduling",
      lead: "Thanksgiving week fills up fast. The weekend before is the date most groups can still hold. Let people mark those days instead of polling the chat.",
      pickHeading: "Dates that get answers",
      pick: "The template is the Friday, Saturday, and Sunday before the fourth Thursday in November, 15:00–21:00. Thanksgiving day itself is left out, because a lot of people are already committed. If that weekend has almost passed, next year is used. Change the hours if you are hosting a lunch.",
      deadlineHeading: "Ask early enough to cook",
      deadline:
        "A week before the earliest date is a reasonable cutoff for a headcount. Autoki does not send reminders, so write the date in the message.",
      sampleHeading: "Message to paste",
      sample:
        "Friendsgiving — which of these can you make? No account needed.\n(paste the link)\nI'll plan food from whoever has answered by Sunday.",
      copyLabel: "Copy message",
      copiedLabel: "Copied",
      faqHeading: "Questions",
      faqs: [
        {
          question: "Does this include Thanksgiving day?",
          answer:
            "Not in the template. Add it on the create form if your group is meeting that Thursday.",
        },
        {
          question: "Can guests say maybe?",
          answer: "Yes. Maybe is kept separate from a firm yes when you look at the overlap.",
        },
        {
          question: "Is it free?",
          answer: "Yes. No signup for you or for guests.",
        },
      ],
      cta: "Start with this template",
      relatedHeading: "Related",
    },
  },
  "book-club": {
    en: {
      htmlTitle: "Book club scheduler — pick the next meeting night | Autoki",
      description:
        "Find the next book club night. Tuesday evenings are filled in, and you can switch the day. Free, no signup.",
      h1: "Book club scheduling",
      lead: "A standing Tuesday still needs a check when people travel. Offer the next few and meet on the one that fills up.",
      pickHeading: "Dates that get answers",
      pick: "The template is the next four Tuesdays, 19:00–21:00. If your club meets on another night, change the dates before you create the event. One month of Tuesdays is enough. A longer list is slower to answer.",
      deadlineHeading: "Leave time to read",
      deadline:
        "Ask for the date early if the group is still finishing the book, and say so in the message. Autoki does not track reading or send reminders.",
      sampleHeading: "Message to paste",
      sample:
        "Next book club — mark which Tuesday you can do. No account needed.\n(paste the link)\nI'll confirm the chapter once the date is in.",
      copyLabel: "Copy message",
      copiedLabel: "Copied",
      faqHeading: "Questions",
      faqs: [
        {
          question: "Can we switch off Tuesdays?",
          answer: "Yes. The Tuesday list is only a default. Edit the days on the create form.",
        },
        {
          question: "Does this keep a record of what we read?",
          answer: "No. It only helps you pick a time.",
        },
        {
          question: "Do members need an account?",
          answer: "No. They open one link and mark when they are free.",
        },
      ],
      cta: "Start with this template",
      relatedHeading: "Related",
    },
  },
  "game-night": {
    en: {
      htmlTitle: "D&D and game night scheduler — find a night the table is free | Autoki",
      description:
        "Collect when the group is free for D&D or game night. Friday evenings are filled in. Free, no signup.",
      h1: "D&D and game night scheduling",
      lead: "A session needs the whole table, not a majority. Offer a few Friday evenings and see which one everyone can actually play.",
      pickHeading: "Dates that get answers",
      pick: "The template is the next four Fridays, 18:00–22:00. People mark the hours they are free, so a late arrival shows up as a gap instead of a vague “maybe evening.” If you play on Sunday, change the days first. This does not manage characters, initiatives, or a campaign calendar.",
      deadlineHeading: "Lock the table",
      deadline:
        "Ask for answers a few days ahead so the host can set the table. Autoki does not remind players.",
      sampleHeading: "Message for the group chat",
      sample:
        "Game night — mark the hours you can play. No account needed.\n(paste the link)\nI'll call the session once everyone has answered.",
      copyLabel: "Copy message",
      copiedLabel: "Copied",
      faqHeading: "Questions",
      faqs: [
        {
          question: "Will it show if one player is missing?",
          answer:
            "Yes. A time where everyone answered yes or maybe is marked. One no is enough to see that the full table is not free.",
        },
        {
          question: "Can we schedule a one-shot on Saturday?",
          answer: "Yes. Replace the Fridays on the create form.",
        },
        {
          question: "Is it free?",
          answer: "Yes. No account.",
        },
      ],
      cta: "Start with this template",
      relatedHeading: "Related",
    },
  },
  "study-group": {
    en: {
      htmlTitle: "Study group scheduler — find a time between classes | Autoki",
      description:
        "Collect when a study group can meet. Late weekday afternoons are filled in. Free, no signup.",
      h1: "Study group scheduling",
      lead: "Class schedules do not match, and a group chat will not line them up. Offer a few late afternoons and meet when the overlap is real.",
      pickHeading: "Hours to offer",
      pick: "The template is the next four Monday-to-Thursday afternoons, 16:00–20:00. Fridays are left out because a lot of groups treat them as gone. Add an evening or a weekend on the create form if that is when you actually study. The form does not know anyone's class calendar. People mark it themselves.",
      deadlineHeading: "Decide before the library closes",
      deadline:
        "Put a same-week deadline in the message if you need a room. Autoki does not send reminders or reserve a room.",
      sampleHeading: "Message to paste",
      sample:
        "Study group — mark when you're free this week. No account needed.\n(paste the link)\nI'll book a room from the answers tonight.",
      copyLabel: "Copy message",
      copiedLabel: "Copied",
      faqHeading: "Questions",
      faqs: [
        {
          question: "Can each person use their own time zone?",
          answer:
            "Yes, if someone is remote. A group on one campus can ignore time zones and just mark local hours.",
        },
        {
          question: "Does this sync with a school calendar?",
          answer: "No. It is only an availability poll.",
        },
        {
          question: "Is it free for students?",
          answer: "Yes. It is free for everyone, with no account.",
        },
      ],
      cta: "Start with this template",
      relatedHeading: "Related",
    },
  },
};

// Korean articles live in {@link koPages} so this file stays the ja/en catalog.
for (const [id, ko] of Object.entries(koPages)) {
  pages[id] = { ...pages[id], ko };
}

/**
 * Short labels the use-case templates print outside the article body.
 *
 * Breadcrumbs and the index's comparison link call this. The guides label
 * matches the index h1 in Japanese and Korean. English keeps the shorter
 * word already in the breadcrumb.
 *
 * @param locale - Page language.
 * @returns Home, guides, and comparison-link labels.
 * @example
 * ```ts
 * occasionFrameLabels("ko").guides;
 * ```
 */
export function occasionFrameLabels(locale: Locale): { home: string; guides: string; compare: string } {
  if (locale === "en") {
    return {
      home: "Home",
      guides: "Guides",
      compare: "Compare Doodle, When2meet, Rallly, Crab Fit, LettuceMeet, and WhenIsGood",
    };
  }
  if (locale === "ko") {
    return {
      home: "홈",
      guides: "모임 날짜 정하기",
      compare: "다른 도구와 비교",
    };
  }
  return {
    home: "ホーム",
    guides: "場面ごとの使い方",
    compare: "調整さん・伝助・Doodle・When2meetと比べる",
  };
}

/**
 * Landing copy for one occasion, in one language.
 *
 * The use-case pages call this while rendering. A missing side means that
 * language has no article, and the route should 404.
 *
 * @param id - Catalog id.
 * @param locale - Page language.
 * @returns Copy, or null when that side does not exist.
 * @example
 * ```ts
 * occasionCopy("bonenkai", "ja")?.h1;
 * ```
 */
export function occasionCopy(id: string, locale: Locale): OccasionPageCopy | null {
  return pages[id]?.[locale] ?? null;
}

/**
 * Copy for the index that lists every use case in one language.
 *
 * `/tsukaikata`, `/en/use-cases`, and `/ko/use-cases` render this.
 *
 * @param locale - Page language.
 * @returns Index headings, a sample message, and a short FAQ.
 */
export function occasionIndexCopy(locale: Locale): OccasionPageCopy {
  if (locale === "en") return enIndex;
  if (locale === "ko") return koIndex;
  return jaIndex;
}
