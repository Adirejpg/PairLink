// Every player-facing string. The game is Hebrew only (SPEC §2).
import type { MoveError } from "../lib/game";

export const he = {
  title: "שרשרת",
  tagline: "חידת צירופי מילים יומית",
  puzzleNumber: (n: number) => `חידה #${n}`,
  startLabel: "מילת פתיחה",
  targetLabel: "מילת יעד",
  parLabel: (n: number) => `שיא: ${n} צעדים`,
  chainLabel: "השרשרת שלך",
  inputLabel: "המילה הבאה בשרשרת",
  inputPlaceholder: "הקלידו מילה",
  submit: "הוספה",
  attempts: "ניסיונות",
  time: "זמן",
  steps: "צעדים",
  hint: "רמז",
  hintButton: "רמז (פעם אחת)",
  hintText: (letter: string) => `המילה הבאה מתחילה באות ${letter}`,
  hintNone: "אין רמז זמין כרגע",
  routeButton: "תקועים? הראו לי את המילה הבאה",
  routeConfirm: "זה יחשוף את המילה הבאה בדרך הקצרה ביותר מהמקום שלכם עכשיו, ויסומן בתוצאה. להמשיך?",
  routeNext: "הראו לי את המילה הבאה",
  routeRemaining: (n: number) => (n === 1 ? "ועוד מילה אחת עד היעד" : `ועוד ${n} מילים עד היעד`),
  routeYes: "כן, הראו",
  routeNo: "ביטול",
  routeTitle: (steps: number) => (steps === 1 ? "הדרך הקצרה מכאן: צעד אחד" : `הדרך הקצרה מכאן: ${steps} צעדים`),
  solvedTitle: "כל הכבוד!",
  solvedText: (steps: number, par: number) =>
    steps === par ? `פתרת ב־${steps} צעדים, הדרך הקצרה ביותר!` : `פתרת ב־${steps} צעדים. הדרך הקצרה ביותר: ${par}.`,
  shortestPath: "דרך קצרה אפשרית",
  routesSummary: (count: number, par: number, mine: boolean) =>
    mine
      ? count === 1
        ? "מצאת את הדרך הקצרה היחידה!"
        : `מצאת אחת מ־${count} הדרכים הקצרות ביותר`
      : count === 1
        ? `הדרך הקצרה ביותר (${par} צעדים)`
        : `יש ${count} דרכים קצרות של ${par} צעדים`,
  otherRoutes: "דרכים קצרות אחרות",
  yourRoute: "הדרך שלך",
  moreRoutes: (n: number) => (n === 1 ? "ועוד דרך אחת" : `ועוד ${n} דרכים`),
  didYouMean: "אולי התכוונתם ל:",
  unknownTypo: "המילה הזו לא במאגר שלנו. אולי שגיאת הקלדה?",
  gap: (between: number) =>
    between === 1
      ? "המילה במאגר, אבל עוד לא מתחברת לשרשרת. חסרה מילה אחת באמצע."
      : between <= 3
        ? `המילה במאגר, אבל עוד לא מתחברת לשרשרת. חסרות ${between} מילים באמצע.`
        : "המילה במאגר, אבל היא עוד רחוקה מהשרשרת.",
  share: "העתקת תוצאה",
  copied: "התוצאה הועתקה",
  shareText: (n: number, attempts: number, time: string, steps: number, par: number, hint: boolean, routeWords: number) =>
    `שרשרת #${n}\n${attempts} ניסיונות · ${time} · ${steps} צעדים (שיא: ${par})\n${
      routeWords > 0
        ? routeWords === 1
          ? "נחשפה מילה אחת מהדרך"
          : `נחשפו ${routeWords} מילים מהדרך`
        : hint
          ? "עם רמז"
          : "ללא רמז"
    }`,
  noPuzzle: "אין חידה להיום. נסו שוב מאוחר יותר.",
  linkedVia: "דרך",
  streak: "רצף",
  played: "משחקים",
  howToPlay: "איך משחקים?",
  rules: [
    "מתחילים ממילת הפתיחה ומנסים להגיע למילת היעד.",
    "כל מילה חדשה צריכה ליצור צירוף מוכר עם מילה שכבר בשרשרת, למשל ״בית״ ו״ספר״ יוצרות ״בית ספר״.",
    "המילה הראשונה מתחברת למילת הפתיחה. אחר כך אפשר להמשיך מכל מילה בשרשרת חוץ ממילת הפתיחה.",
    "סדר המילים בצירוף לא משנה, וכל מילה נכנסת פעם אחת בלבד.",
    "תמיד אפשר לנצח. התוצאה נמדדת במספר הניסיונות ובזמן.",
  ],
  reportMissing: "חסר צירוף שהיה צריך לעבוד? ספרו לנו",
  reportFooter: "מצאתם צירוף חסר? דווחו כאן",
  credits: "נתוני הצירופים מבוססים בחלקם על ויקימילון, ברישיון CC BY-SA 4.0.",
  errors: {
    not_single_word: "יש להקליד מילה אחת בעברית",
    unknown_word: "המילה הזו עוד לא במאגר שלנו",
    already_in_chain: "המילה כבר בשרשרת",
    start_word_used: "אי אפשר להמשיך ממילת הפתיחה",
    no_pair: "המילה במאגר, אבל אין לה צירוף עם אף מילה בשרשרת",
    bad_chain: "משהו השתבש. נסו לרענן את הדף.",
    network: "אין חיבור כרגע. נסו שוב.",
  } satisfies Record<MoveError | "network", string>,
} as const;
