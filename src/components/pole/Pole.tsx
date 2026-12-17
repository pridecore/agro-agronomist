"use client";

// Демо «Поле»: кабінет агронома господарства на 9 полів (1 240 га, Полтавська обл.). Поля зі статусом та історією,
// огляди з порівнянням із порогом шкодочинності й рекомендацією препарату, тижневий план техніки з погодними
// вікнами для обприскування, склад ЗЗР і добрив зі списанням, картки техніки та стрічка сповіщень агента.
// Бекенду немає: стан зберігається в localStorage.
import { useEffect, useState } from "react";
import Image from "next/image";
import { Link } from "@/i18n/navigation";

const CROP_PHOTO = ["wheat", "sunflower", "corn"];
// Поля: [культура, площа га]
const FIELDS: [number, number][] = [
  [0, 142],
  [1, 128],
  [0, 186],
  [2, 96],
  [1, 220],
  [0, 118],
  [2, 164],
  [1, 104],
  [2, 82],
];
const AREA = FIELDS.reduce((a, f) => a + f[1], 0);
// Препарати: [тип 0 ЗЗР / 1 добриво, одиниця 0 л / 1 кг, мінімальний залишок, ціна $ за одиницю]
const PROD: [number, number, number, number][] = [
  [0, 0, 60, 24],
  [0, 0, 40, 38],
  [0, 0, 80, 11],
  [1, 0, 8000, 0.32],
  [1, 1, 8000, 0.41],
];
// Проблеми з огляду: [поріг шкодочинності %, препарат, норма на га]
const PROBS: [number, number, number][] = [
  [10, 0, 0.6],
  [8, 1, 0.15],
  [12, 2, 1],
  [15, 4, 100],
];
// Техніка: [фото, що виконує: 0 обприскування / 1 добрива / 2 обробіток / 3 збирання, га за день, пальне л/га, пальне з початку травня л]
const MACH: [string, number, number, number, number][] = [
  ["sprayer", 0, 120, 1.1, 410],
  ["", 1, 100, 0.7, 230],
  ["", 2, 60, 4.2, 1180],
  ["aerial", 0, 40, 0, 0],
  ["combine", 3, 0, 0, 95],
];
// Прогноз на тиждень 18–24 травня: [вітер м/с, опади мм]
const WX: [number, number][] = [
  [4, 0],
  [3, 0],
  [5, 8],
  [9, 0],
  [5, 0],
  [4, 0],
  [7, 0],
];
const WIND_MAX = 6;
const DAYS = 7;
const TODAY = 0; // понеділок, 18 травня
const sprayOk = (d: number) => WX[d][0] <= WIND_MAX && WX[d][1] === 0;
const day = (d: number) => `2026-05-${18 + d}`;
const SCOUT_DAYS = 7; // поле без огляду довше - у «Потребує уваги»
const CROP_C = ["#facc15", "#4ade80", "#60a5fa"];
// Відмінки в uk: 1 / 2–4 / 5+, 11–14 - як 5+
const pl = (n: number, f: [string, string, string]) => {
  const a = n % 10,
    b = n % 100;
  return f[
    a === 1 && b !== 11 ? 0 : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 1 : 2
  ];
};

// op: 0 обприскування, 1 внесення добрив, 2 культивація, 3 огляд дроном, 4 ТО, 5 сівба
type Task = {
  id: number;
  f: number;
  m: number;
  d: number;
  len: number;
  op: number;
  p: number;
  dose: number;
  ha: number;
  done: boolean;
};
type Op = {
  f: number;
  d: string;
  op: number;
  p: number;
  dose: number;
  ha: number;
};
type Scout = {
  id: number;
  f: number;
  d: string;
  tm: string;
  pr: number;
  pct: number;
  pts: number;
  ph: boolean;
  by: number;
};
type Recv = { p: number; q: number; d: string };
// k: 0 поріг перевищено (s), 1 вікна для обприскування, 2 мало на складі (p, a - доступно на момент сповіщення), 3 завдання виконано (task)
type Msg = {
  id: number;
  k: number;
  tm: string;
  s?: number;
  p?: number;
  a?: number;
  task?: number;
  ok?: boolean;
};
// mst - статус техніки: 0 готова, 1 у роботі, 2 ремонт, 3 ТО
type S = {
  tasks: Task[];
  ops: Op[];
  scouts: Scout[];
  stock: number[];
  recv: Recv[];
  mst: number[];
  msgs: Msg[];
};
type Plan = {
  f: number;
  p: number;
  dose: number;
  op: number;
  m: number;
  d: number;
};

const S0: S = {
  tasks: [
    {
      id: 1,
      f: 6,
      m: 1,
      d: 0,
      len: 2,
      op: 1,
      p: 4,
      dose: 100,
      ha: 46,
      done: false,
    },
    {
      id: 2,
      f: 4,
      m: 2,
      d: 1,
      len: 4,
      op: 2,
      p: -1,
      dose: 0,
      ha: 0,
      done: false,
    },
    {
      id: 3,
      f: 5,
      m: 0,
      d: 4,
      len: 1,
      op: 0,
      p: 1,
      dose: 0.15,
      ha: 0,
      done: false,
    },
    {
      id: 4,
      f: 3,
      m: 3,
      d: 4,
      len: 3,
      op: 3,
      p: -1,
      dose: 0,
      ha: 0,
      done: false,
    },
    {
      id: 5,
      f: -1,
      m: 4,
      d: 2,
      len: 2,
      op: 4,
      p: -1,
      dose: 0,
      ha: 0,
      done: false,
    },
  ],
  ops: [
    { f: 0, d: "2026-04-12", op: 1, p: 4, dose: 100, ha: 142 },
    { f: 2, d: "2026-04-10", op: 1, p: 4, dose: 100, ha: 186 },
    { f: 5, d: "2026-04-14", op: 1, p: 3, dose: 90, ha: 118 },
    { f: 1, d: "2026-04-22", op: 5, p: -1, dose: 0, ha: 128 },
    { f: 7, d: "2026-04-23", op: 5, p: -1, dose: 0, ha: 104 },
    { f: 4, d: "2026-04-24", op: 5, p: -1, dose: 0, ha: 220 },
    { f: 3, d: "2026-04-27", op: 5, p: -1, dose: 0, ha: 96 },
    { f: 6, d: "2026-04-28", op: 5, p: -1, dose: 0, ha: 164 },
    { f: 2, d: "2026-04-29", op: 0, p: 2, dose: 1, ha: 186 },
    { f: 8, d: "2026-04-29", op: 5, p: -1, dose: 0, ha: 82 },
    { f: 0, d: "2026-05-02", op: 0, p: 2, dose: 1, ha: 142 },
  ],
  scouts: [
    {
      id: 1,
      f: 8,
      d: "2026-05-13",
      tm: "10:20",
      pr: 2,
      pct: 9,
      pts: 5,
      ph: false,
      by: 1,
    },
    {
      id: 2,
      f: 0,
      d: "2026-05-14",
      tm: "07:55",
      pr: 2,
      pct: 5,
      pts: 4,
      ph: false,
      by: 1,
    },
    {
      id: 3,
      f: 4,
      d: "2026-05-15",
      tm: "09:05",
      pr: 1,
      pct: 3,
      pts: 6,
      ph: false,
      by: 0,
    },
    {
      id: 4,
      f: 6,
      d: "2026-05-16",
      tm: "08:15",
      pr: 3,
      pct: 20,
      pts: 5,
      ph: false,
      by: 1,
    },
    {
      id: 5,
      f: 2,
      d: "2026-05-18",
      tm: "07:40",
      pr: 0,
      pct: 15,
      pts: 6,
      ph: true,
      by: 0,
    },
  ],
  stock: [140, 30, 210, 26000, 21000],
  recv: [
    { p: 3, q: 20000, d: "2026-04-06" },
    { p: 0, q: 100, d: "2026-05-11" },
  ],
  mst: [0, 1, 1, 0, 3],
  msgs: [
    { id: 1, k: 1, tm: "06:00" },
    { id: 2, k: 2, p: 1, tm: "06:05" },
    { id: 3, k: 0, s: 5, tm: "07:52" },
  ],
};
const SF0 = { f: 2, pr: 0, pct: "", pts: "6", ph: false };

const T = {
  uk: {
    brand: "Поле · кабінет агронома",
    sub: (a: string) => `${FIELDS.length} полів · ${a} га · Полтавська обл.`,
    demoBar: "Демо · Приклад",
    site: "Сайт розробника",
    tabs: [
      "Огляд",
      "Поля",
      "Огляди",
      "План робіт",
      "Склад",
      "Техніка",
      "Агент",
    ],
    crops: ["Пшениця озима", "Соняшник", "Кукурудза"],
    stages: ["вихід у трубку", "2–4 листки", "3–5 листків"],
    field: (f: number) => `Поле ${f + 1}`,
    norm: "норма",
    feed: "потрібне підживлення",
    probs: ["Бура іржа", "Шкідники (попелиця)", "Бурʼяни", "Нестача азоту"],
    prod: ["Фунгіцид", "Інсектицид", "Гербіцид", "КАС-32", "Аміачна селітра"],
    prodKind: ["ЗЗР", "добриво"],
    units: ["л", "кг"],
    perHa: ["л/га", "кг/га"],
    ha: "га",
    perDay: "га/день",
    ops: [
      "Обприскування",
      "Внесення добрив",
      "Культивація",
      "Огляд дроном",
      "ТО",
      "Сівба",
    ],
    mach: [
      "Обприскувач самохідний",
      "Розкидач добрив",
      "Трактор 2 з культиватором",
      "Агродрон",
      "Комбайн",
    ],
    mshort: ["Обприскувач", "Розкидач", "Трактор 2", "Дрон", "Комбайн"],
    operators: [
      "Пилипенко В.",
      "Гончаренко С.",
      "Мороз І.",
      "Кравець Д.",
      "Литвин О.",
    ],
    agros: ["Сидоренко О.", "Бойко Т."],
    mst: ["готова", "у роботі", "ремонт", "ТО"],
    wd: ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Нд"],
    ms: "м/с",
    rain: (mm: number) => `дощ ${mm} мм`,
    fFilter: ["Усі", "Потребують уваги"],
    meta: ["Культура", "Площа", "Фаза", "Статус"],
    recTitle: "Рекомендація",
    recRows: ["Препарат", "Потрібно на поле", "Вартість", "Вікно для робіт"],
    avail: (v: string) => `доступно ${v}`,
    noWindow: "цього тижня вікна немає",
    anyWeather: "погода не обмежує",
    createTask: "Створити завдання",
    plannedOn: (m: string, d: string) => `У плані: ${m}, ${d}`,
    newScout: "Новий огляд цього поля",
    tasksL: "Заплановані роботи",
    noTasks: "Немає запланованих робіт",
    history: "Історія поля",
    scoutLine: (prob: string, pct: number, pts: number, by: string) =>
      `Огляд: ${prob.toLowerCase()} ${pct}%, точок ${pts} · ${by}`,
    over: (pct: number, th: number) => `${pct}% · поріг ${th}%`,
    overYes: "Поріг шкодочинності перевищено",
    overNo: "Нижче порогу, обробка не потрібна",
    sForm: "Новий огляд",
    sField: "Поле",
    sProb: "Проблема",
    sPct: "Уражено рослин, %",
    sPts: "Точок огляду",
    sPhoto: "Додати фото з поля",
    sPhotoOn: "Фото з поля",
    sSave: "Зберегти огляд",
    sSaved: (f: string) => `Огляд збережено · ${f}`,
    sList: "Журнал оглядів",
    sMeta: (d: string, by: string, pts: number) =>
      `${d} · ${by} · точок ${pts}`,
    openField: "Відкрити поле",
    planTitle: "План робіт на тиждень",
    planNote: `Обприскування лише в дні без дощу й при вітрі до ${WIND_MAX} м/с`,
    legend: ["обприскування", "добрива", "обробіток і огляд", "ТО"],
    recsTitle: "Рекомендації без завдання",
    noRecs: "Усі рекомендації вже в плані",
    added: "Завдання додано в план",
    pdTitle: "Нове завдання",
    pdMachine: "Техніка",
    pdDay: "День початку",
    dn: (n: number) => `${n} ${n === 1 ? "день" : n < 5 ? "дні" : "днів"}`,
    pdLen: (n: string) => `Тривалість: ${n}`,
    busy: (x: string) => `зайнято: ${x}`,
    rainB: "дощ",
    windB: (w: number) => `вітер ${w} м/с`,
    noFit: "не вміщується в тиждень",
    repair: "техніка в ремонті",
    short: (a: string) =>
      `На складі не вистачає: доступно ${a}. Оформіть надходження до початку робіт.`,
    pdCreate: "Додати в план",
    noDay:
      "Для цієї техніки цього тижня немає вільних днів із придатною погодою",
    close: "Закрити",
    tdRows: ["Техніка", "Дні", "Списати після виконання", "Виконано"],
    markDone: "Позначити виконаним",
    cancelTask: "Скасувати завдання",
    doneNote: "Виконано, препарат списано зі складу",
    noStock: (need: string, have: string) =>
      `На складі ${have}, потрібно ${need}. Спершу оформіть надходження.`,
    stockCols: [
      "Препарат",
      "Залишок",
      "Заплановано",
      "Доступно",
      "Мінімум",
      "Вартість залишку",
    ],
    lowBadge: "мало",
    stockNote:
      "Доступно = залишок мінус те, що вже заплановано в роботах. Нижче мінімуму позначено червоним.",
    recvTitle: "Надходження",
    recvProd: "Препарат",
    recvQty: "Кількість",
    recvBtn: "Оприбуткувати",
    recvDone: (x: string) => `Оприбутковано: ${x}`,
    logTitle: "Журнал руху",
    logOut: "Списання",
    logIn: "Надходження",
    mOperator: "Механізатор",
    mCur: "Поточне завдання",
    mNone: "Завдань на тижні немає",
    mProg: (a: string, b: string) => `${a} з ${b} га`,
    mShift: "Оброблено за зміну, га",
    mAdd: "Внести",
    mFuel: "Пальне за травень",
    electric: "електро, акумулятори",
    mRepair: (n: number) =>
      `Техніка в ремонті. Перенесіть завдання в плані: ${n}`,
    mFinish: "Завершити",
    agentTitle: "Поле · помічник агронома",
    agentSub: "сповіщення в Telegram",
    ack: "Прийнято",
    acked: "прийнято",
    inPlan: "Завдання вже в плані",
    treated: "Поле оброблено",
    order: "Оформити надходження",
    mThreshold: (
      f: string,
      prob: string,
      pct: number,
      th: number,
      prod: string,
      dose: string,
      total: string,
    ) =>
      `${f}: ${prob.toLowerCase()} на ${pct}% рослин, поріг ${th}%. Рекомендую ${prod.toLowerCase()} ${dose}, на поле потрібно ${total}.`,
    mWindow: (ok: string, bad: string) =>
      `Вікна для обприскування цього тижня: ${ok}. Не підходять: ${bad}.`,
    mLow: (p: string, a: string, min: string) =>
      `${p}: з урахуванням запланованого залишиться ${a}, мінімум ${min}. Оформити надходження?`,
    mDone: (m: string, what: string, ha: string, w: string) =>
      `${m} завершив: ${what}, ${ha} га.${w ? ` Списано: ${w}.` : ""}`,
    demo: "Демо-проєкт. Дані вигадані, зміни зберігаються лише у вашому браузері.",
    reset: "Скинути демо",
    // Огляд
    ovKpi: [
      "Поля з проблемами",
      "Роботи на тижні",
      "Дні для обприскування",
      "Мало на складі",
    ],
    ovSub0: (m: number) => (m ? `без завдання: ${m}` : "усі вже в плані"),
    ovSub1: (today: number, rep: number) =>
      `сьогодні: ${today}${rep ? ` · техніка в ремонті: ${rep}` : ""}`,
    ovSub2: (why: string) => (why ? `сьогодні ні: ${why}` : "сьогодні можна"),
    ovSub3: (names: string) => names || "усе вище мінімуму",
    fieldsN: (n: number) => `${n} ${pl(n, ["поле", "поля", "полів"])}`,
    tasksN: (n: number) => `${n} ${pl(n, ["завдання", "завдання", "завдань"])}`,
    fieldsTitle: "Поля зараз",
    fieldsNote: "Натисніть поле, щоб відкрити його картку",
    lastScout: (d: string) => `огляд ${d}`,
    neverScout: "оглядів ще не було",
    nextWork: (w: string) => `далі: ${w}`,
    noWork: "робіт не заплановано",
    attention: "Потребує уваги",
    allClear: "Зараз нічого не потребує уваги.",
    attNoTask: (n: string) => `Поріг перевищено, завдання немає: ${n}`,
    attRepair: (n: string) => `Техніка в ремонті, перенести: ${n}`,
    attLow: (p: string, a: string) => `Мало на складі: ${p}, доступно ${a}`,
    attStale: (n: string) => `Без огляду понад ${SCOUT_DAYS} днів: ${n}`,
    attUnread: (n: number) => `Непрочитані сповіщення агента: ${n}`,
    cropTitle: "Площа за культурами",
    cropSub: (a: string) => `усього ${a} га`,
    cropIssue: (a: string) => `з проблемами ${a}`,
    report: "Звіт власнику",
    reportSub: "щоранку в Telegram",
    rep: {
      today: (d: string, x: string, all: number) =>
        `Сьогодні ${d}: у роботі ${x}, усього на тижні ${all}.`,
      spray: (why: string, ok: string) =>
        `${why ? `Обприскувати сьогодні не можна: ${why}.` : "Обприскувати сьогодні можна."} Вікна до кінця тижня: ${ok || "немає"}.`,
      issues: (n: string, names: string) =>
        names
          ? `Поріг шкодочинності перевищено на ${n}: ${names}.`
          : "Порогів шкодочинності не перевищено.",
      done: (ha: string) => `Оброблено за тиждень: ${ha} га.`,
      stock: (names: string) =>
        names ? `Мало на складі: ${names}.` : "Склад вище мінімуму.",
    },
  },
  en: {
    brand: "Pole · agronomist's desk",
    sub: (a: string) => `${FIELDS.length} fields · ${a} ha · Poltava region`,
    demoBar: "Demo platform · Example",
    site: "Developer's site",
    tabs: [
      "Overview",
      "Fields",
      "Scouting",
      "Work plan",
      "Stock",
      "Machinery",
      "Agent",
    ],
    crops: ["Winter wheat", "Sunflower", "Corn"],
    stages: ["stem elongation", "2–4 leaves", "3–5 leaves"],
    field: (f: number) => `Field ${f + 1}`,
    norm: "normal",
    feed: "needs feeding",
    probs: ["Brown rust", "Pests (aphids)", "Weeds", "Nitrogen deficiency"],
    prod: [
      "Fungicide",
      "Insecticide",
      "Herbicide",
      "UAN-32",
      "Ammonium nitrate",
    ],
    prodKind: ["crop protection", "fertilizer"],
    units: ["l", "kg"],
    perHa: ["l/ha", "kg/ha"],
    ha: "ha",
    perDay: "ha/day",
    ops: [
      "Spraying",
      "Fertilizing",
      "Cultivation",
      "Drone scouting",
      "Service",
      "Sowing",
    ],
    mach: [
      "Self-propelled sprayer",
      "Fertilizer spreader",
      "Tractor 2 with cultivator",
      "Farm drone",
      "Combine",
    ],
    mshort: ["Sprayer", "Spreader", "Tractor 2", "Drone", "Combine"],
    operators: [
      "Pylypenko V.",
      "Honcharenko S.",
      "Moroz I.",
      "Kravets D.",
      "Lytvyn O.",
    ],
    agros: ["Sydorenko O.", "Boiko T."],
    mst: ["ready", "working", "repair", "service"],
    wd: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    ms: "m/s",
    rain: (mm: number) => `rain ${mm} mm`,
    fFilter: ["All", "Need attention"],
    meta: ["Crop", "Area", "Stage", "Status"],
    recTitle: "Recommendation",
    recRows: ["Product", "Needed for the field", "Cost", "Work window"],
    avail: (v: string) => `${v} available`,
    noWindow: "no window this week",
    anyWeather: "weather is not a limit",
    createTask: "Create task",
    plannedOn: (m: string, d: string) => `Planned: ${m}, ${d}`,
    newScout: "New scouting of this field",
    tasksL: "Planned work",
    noTasks: "No work planned",
    history: "Field history",
    scoutLine: (prob: string, pct: number, pts: number, by: string) =>
      `Scouting: ${prob.toLowerCase()} ${pct}%, ${pts} points · ${by}`,
    over: (pct: number, th: number) => `${pct}% · threshold ${th}%`,
    overYes: "Economic threshold exceeded",
    overNo: "Below threshold, no treatment needed",
    sForm: "New scouting",
    sField: "Field",
    sProb: "Issue",
    sPct: "Plants affected, %",
    sPts: "Scouting points",
    sPhoto: "Add a field photo",
    sPhotoOn: "Field photo",
    sSave: "Save scouting",
    sSaved: (f: string) => `Scouting saved · ${f}`,
    sList: "Scouting log",
    sMeta: (d: string, by: string, pts: number) =>
      `${d} · ${by} · ${pts} points`,
    openField: "Open field",
    planTitle: "Work plan for the week",
    planNote: `Spraying only on days without rain and with wind up to ${WIND_MAX} m/s`,
    legend: ["spraying", "fertilizing", "tillage and scouting", "service"],
    recsTitle: "Recommendations without a task",
    noRecs: "All recommendations are already planned",
    added: "Task added to the plan",
    pdTitle: "New task",
    pdMachine: "Machine",
    pdDay: "Start day",
    dn: (n: number) => `${n} ${n === 1 ? "day" : "days"}`,
    pdLen: (n: string) => `Duration: ${n}`,
    busy: (x: string) => `busy: ${x}`,
    rainB: "rain",
    windB: (w: number) => `wind ${w} m/s`,
    noFit: "doesn't fit the week",
    repair: "machine under repair",
    short: (a: string) =>
      `Not enough in stock: ${a} available. Book a delivery before the work starts.`,
    pdCreate: "Add to plan",
    noDay: "This machine has no free days with suitable weather this week",
    close: "Close",
    tdRows: ["Machine", "Days", "Write off when done", "Done"],
    markDone: "Mark as done",
    cancelTask: "Cancel task",
    doneNote: "Done, product written off from stock",
    noStock: (need: string, have: string) =>
      `${have} in stock, ${need} needed. Book a delivery first.`,
    stockCols: [
      "Product",
      "In stock",
      "Planned",
      "Available",
      "Minimum",
      "Stock value",
    ],
    lowBadge: "low",
    stockNote:
      "Available = stock minus what is already planned. Items below the minimum are marked red.",
    recvTitle: "Delivery",
    recvProd: "Product",
    recvQty: "Quantity",
    recvBtn: "Receive",
    recvDone: (x: string) => `Received: ${x}`,
    logTitle: "Stock log",
    logOut: "Write-off",
    logIn: "Delivery",
    mOperator: "Operator",
    mCur: "Current task",
    mNone: "No tasks this week",
    mProg: (a: string, b: string) => `${a} of ${b} ha`,
    mShift: "Processed this shift, ha",
    mAdd: "Log",
    mFuel: "Fuel in May",
    electric: "electric, batteries",
    mRepair: (n: number) =>
      `Machine under repair. Move its tasks in the plan: ${n}`,
    mFinish: "Finish",
    agentTitle: "Pole · agronomist's assistant",
    agentSub: "Telegram alerts",
    ack: "Got it",
    acked: "confirmed",
    inPlan: "Task already planned",
    treated: "Field treated",
    order: "Book a delivery",
    mThreshold: (
      f: string,
      prob: string,
      pct: number,
      th: number,
      prod: string,
      dose: string,
      total: string,
    ) =>
      `${f}: ${prob.toLowerCase()} on ${pct}% of plants, threshold ${th}%. I suggest ${prod.toLowerCase()} at ${dose}, ${total} needed for the field.`,
    mWindow: (ok: string, bad: string) =>
      `Spraying windows this week: ${ok}. Not suitable: ${bad}.`,
    mLow: (p: string, a: string, min: string) =>
      `${p}: after planned work ${a} will remain, minimum is ${min}. Book a delivery?`,
    mDone: (m: string, what: string, ha: string, w: string) =>
      `${m} finished: ${what}, ${ha} ha.${w ? ` Written off: ${w}.` : ""}`,
    demo: "Demo project. Data is made up; changes stay in your browser only.",
    reset: "Reset demo",
    // Огляд
    ovKpi: [
      "Fields with issues",
      "Work this week",
      "Spraying days",
      "Low in stock",
    ],
    ovSub0: (m: number) => (m ? `without a task: ${m}` : "all already planned"),
    ovSub1: (today: number, rep: number) =>
      `today: ${today}${rep ? ` · machine under repair: ${rep}` : ""}`,
    ovSub2: (why: string) => (why ? `not today: ${why}` : "possible today"),
    ovSub3: (names: string) => names || "all above minimum",
    fieldsN: (n: number) => `${n} ${n === 1 ? "field" : "fields"}`,
    tasksN: (n: number) => `${n} ${n === 1 ? "task" : "tasks"}`,
    fieldsTitle: "Fields now",
    fieldsNote: "Tap a field to open its card",
    lastScout: (d: string) => `scouted ${d}`,
    neverScout: "not scouted yet",
    nextWork: (w: string) => `next: ${w}`,
    noWork: "no work planned",
    attention: "Needs attention",
    allClear: "Nothing needs attention right now.",
    attNoTask: (n: string) => `Threshold exceeded, no task: ${n}`,
    attRepair: (n: string) => `Machine under repair, move: ${n}`,
    attLow: (p: string, a: string) => `Low in stock: ${p}, ${a} available`,
    attStale: (n: string) => `Not scouted for over ${SCOUT_DAYS} days: ${n}`,
    attUnread: (n: number) => `Unread agent alerts: ${n}`,
    cropTitle: "Area by crop",
    cropSub: (a: string) => `${a} ha in total`,
    cropIssue: (a: string) => `with issues ${a}`,
    report: "Report to the owner",
    reportSub: "every morning in Telegram",
    rep: {
      today: (d: string, x: string, all: number) =>
        `Today, ${d}: ${x} in progress, ${all} this week in total.`,
      spray: (why: string, ok: string) =>
        `${why ? `No spraying today: ${why}.` : "Spraying is possible today."} Windows until the end of the week: ${ok || "none"}.`,
      issues: (n: string, names: string) =>
        names
          ? `Economic threshold exceeded on ${n}: ${names}.`
          : "No thresholds exceeded.",
      done: (ha: string) => `Processed this week: ${ha} ha.`,
      stock: (names: string) =>
        names ? `Low in stock: ${names}.` : "Stock is above minimum.",
    },
  },
};

const nowTm = () => new Date().toTimeString().slice(0, 5);
const area = (f: number) => (f < 0 ? 0 : FIELDS[f][1]);
const need = (x: { f: number; p: number; dose: number }) =>
  x.p < 0 ? 0 : x.dose * area(x.f);
const latest = (a: Scout, b: Scout) => b.d.localeCompare(a.d) || b.id - a.id;
const nextId = (xs: { id: number }[]) =>
  Math.max(0, ...xs.map((x) => x.id)) + 1;

export function Pole({ locale }: { locale: string }) {
  const lang = locale === "en" ? "en" : "uk";
  const t = T[lang];
  const key = `pole:${lang}:v1`;
  const loc = lang === "uk" ? "uk-UA" : "en-US";
  const [st, setSt] = useState<S>(S0);
  const [tab, setTab] = useState(0);
  const [fsel, setFsel] = useState(2);
  const [ff, setFf] = useState(0);
  const [sf, setSf] = useState(SF0);
  const [saved, setSaved] = useState<number | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [openT, setOpenT] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [rf, setRf] = useState({ p: 0, q: "" });
  const [shift, setShift] = useState<Record<number, string>>({});

  useEffect(() => {
    const raw = localStorage.getItem(key);
    if (!raw) return;
    try {
      const s = JSON.parse(raw);
      if (
        !Array.isArray(s?.tasks) ||
        !Array.isArray(s.ops) ||
        !Array.isArray(s.scouts) ||
        !Array.isArray(s.recv) ||
        !Array.isArray(s.msgs) ||
        s.stock?.length !== PROD.length ||
        s.mst?.length !== MACH.length
      )
        throw 0;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- одноразове читання localStorage після монтування
      setSt(s);
    } catch {
      localStorage.removeItem(key);
    }
  }, [key]);
  const put = (p: Partial<S>) => {
    const next = { ...st, ...p };
    setSt(next);
    localStorage.setItem(key, JSON.stringify(next));
  };
  const go = (i: number) => {
    setTab(i);
    setNote("");
    setErr("");
  };

  // Формат: у uk десяткова кома й пробіл між тисячами
  const n = (v: number, d = 1) =>
    v.toLocaleString(loc, { maximumFractionDigits: d });
  const usd = (v: number) => `$${Math.round(v).toLocaleString(loc)}`;
  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(lang === "uk" ? "uk-UA" : "en-GB", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  const qty = (p: number, v: number) =>
    `${n(v, Math.abs(v) >= 100 ? 0 : 1)} ${t.units[PROD[p][1]]}`;
  const dose = (p: number, v: number) => `${n(v, 2)} ${t.perHa[PROD[p][1]]}`;
  const dayL = (d: number) => `${t.wd[d]} ${18 + d}`;
  const range = (d: number, len: number) =>
    len > 1 ? `${dayL(d)}–${dayL(d + len - 1)}` : dayL(d);
  const okDays = WX.map((_, d) => d)
    .filter(sprayOk)
    .map((d) => t.wd[d])
    .join(", ");
  const badDays = WX.map(([w, r], d) =>
    sprayOk(d) ? "" : `${t.wd[d]} ${r ? t.rain(r) : t.windB(w)}`,
  )
    .filter(Boolean)
    .join(", ");

  // Склад: доступно = залишок мінус потреба запланованих робіт
  const pending = st.tasks.filter((x) => !x.done);
  const reserved = (p: number) =>
    pending.filter((x) => x.p === p).reduce((a, x) => a + need(x), 0);
  const avail = (p: number) => st.stock[p] - reserved(p);
  const low = (p: number) => avail(p) < PROD[p][2];
  // Проблема поля: останній огляд вище порогу, а після нього не було обробки рекомендованим препаратом
  const issue = (f: number): Scout | undefined => {
    const s = st.scouts.filter((x) => x.f === f).sort(latest)[0];
    if (!s || s.pct < PROBS[s.pr][0]) return undefined;
    return st.ops.some((o) => o.f === f && o.p === PROBS[s.pr][1] && o.d >= s.d)
      ? undefined
      : s;
  };
  const planned = (f: number, p: number) =>
    pending.find((x) => x.f === f && x.p === p);
  const statusOf = (f: number) => {
    const s = issue(f);
    return s
      ? s.pr === 3
        ? { c: "#facc15", txt: t.feed }
        : { c: "#f87171", txt: t.probs[s.pr].toLowerCase() }
      : { c: "#4ade80", txt: t.norm };
  };

  // План: техніка під операцію, тривалість за продуктивністю, причина, чому день не підходить
  const eligible = (op: number) =>
    MACH.map((_, m) => m).filter((m) => MACH[m][1] === (op === 0 ? 0 : 1));
  const len = (m: number, f: number) =>
    Math.max(1, Math.ceil(area(f) / MACH[m][2]));
  const block = (m: number, d: number, L: number, op: number) => {
    if (st.mst[m] === 2) return t.repair;
    if (d + L > DAYS) return t.noFit;
    for (let k = d; k < d + L; k++) {
      const pre = k === d ? "" : `${t.wd[k]}: `;
      const b = pending.find((x) => x.m === m && k >= x.d && k < x.d + x.len);
      if (b) return pre + t.busy(b.f >= 0 ? t.field(b.f) : t.ops[b.op]);
      if (op === 0 && !sprayOk(k))
        return pre + (WX[k][1] ? t.rainB : t.windB(WX[k][0]));
    }
    return "";
  };
  const firstDay = (m: number, f: number, op: number) =>
    WX.map((_, d) => d).find(
      (d) => d >= TODAY && !block(m, d, len(m, f), op),
    ) ?? -1;
  const openPlan = (s: Scout) => {
    const [, p, ds] = PROBS[s.pr];
    const op = PROD[p][0] === 0 ? 0 : 1;
    const ms = eligible(op);
    const m = ms.find((x) => firstDay(x, s.f, op) >= 0) ?? ms[0];
    setPlan({ f: s.f, p, dose: ds, op, m, d: firstDay(m, s.f, op) });
  };
  const plL = plan ? len(plan.m, plan.f) : 0;
  const createTask = () => {
    if (!plan || plan.d < 0 || block(plan.m, plan.d, plL, plan.op)) return;
    const x: Task = {
      id: nextId(st.tasks),
      f: plan.f,
      m: plan.m,
      d: plan.d,
      len: plL,
      op: plan.op,
      p: plan.p,
      dose: plan.dose,
      ha: 0,
      done: false,
    };
    const becameLow = !low(plan.p) && avail(plan.p) - need(x) < PROD[plan.p][2];
    put({
      tasks: [...st.tasks, x],
      msgs: becameLow
        ? [
            ...st.msgs,
            {
              id: nextId(st.msgs),
              k: 2,
              p: plan.p,
              a: avail(plan.p) - need(x),
              tm: nowTm(),
            },
          ]
        : st.msgs,
    });
    setPlan(null);
    setTab(3);
    setNote(t.added);
  };
  // Виконання: списання препарату, запис в історію поля, сповіщення агента
  const doneTask = (id: number) => {
    const x = st.tasks.find((k) => k.id === id);
    if (!x || x.done) return;
    const q = need(x);
    if (x.p >= 0 && st.stock[x.p] < q) {
      setErr(t.noStock(qty(x.p, q), qty(x.p, st.stock[x.p])));
      return;
    }
    put({
      tasks: st.tasks.map((k) =>
        k.id === id ? { ...k, done: true, ha: area(k.f) } : k,
      ),
      stock: st.stock.map((v, i) =>
        i === x.p ? Math.round((v - q) * 10) / 10 : v,
      ),
      ops:
        x.f >= 0
          ? [
              ...st.ops,
              {
                f: x.f,
                d: day(x.d),
                op: x.op,
                p: x.p,
                dose: x.dose,
                ha: area(x.f),
              },
            ]
          : st.ops,
      mst: st.mst.map((v, i) => (i === x.m && x.op === 4 ? 0 : v)),
      msgs: [...st.msgs, { id: nextId(st.msgs), k: 3, task: id, tm: nowTm() }],
    });
    setErr("");
    setNote(t.doneNote);
  };
  const addHa = (x: Task) => {
    const v = Number(shift[x.id]);
    if (!(v > 0)) return;
    setShift({ ...shift, [x.id]: "" });
    const ha = Math.min(area(x.f), x.ha + v);
    if (ha >= area(x.f)) doneTask(x.id);
    else
      put({ tasks: st.tasks.map((k) => (k.id === x.id ? { ...k, ha } : k)) });
  };

  // Огляд
  const pctN = Number(sf.pct);
  const ptsN = Number(sf.pts);
  const sValid =
    sf.pct !== "" &&
    Number.isFinite(pctN) &&
    pctN >= 0 &&
    pctN <= 100 &&
    Number.isInteger(ptsN) &&
    ptsN >= 1 &&
    ptsN <= 30;
  const sOver = sValid && pctN >= PROBS[sf.pr][0];
  const saveScout = () => {
    if (!sValid) return;
    const s: Scout = {
      id: nextId(st.scouts),
      f: sf.f,
      d: day(TODAY),
      tm: nowTm(),
      pr: sf.pr,
      pct: pctN,
      pts: ptsN,
      ph: sf.ph,
      by: 0,
    };
    put({
      scouts: [...st.scouts, s],
      msgs: sOver
        ? [...st.msgs, { id: nextId(st.msgs), k: 0, s: s.id, tm: s.tm }]
        : st.msgs,
    });
    setSaved(s.id);
    setSf({ ...sf, pct: "", ph: false });
  };
  const savedS = st.scouts.find((s) => s.id === saved);

  const receive = () => {
    const q = Number(rf.q);
    if (!(q > 0)) return;
    put({
      stock: st.stock.map((v, i) => (i === rf.p ? v + q : v)),
      recv: [...st.recv, { p: rf.p, q, d: day(TODAY) }],
    });
    setNote(t.recvDone(`${t.prod[rf.p]} ${qty(rf.p, q)}`));
    setRf({ ...rf, q: "" });
  };

  const fuel = (m: number) =>
    MACH[m][4] +
    st.tasks
      .filter((x) => x.m === m)
      .reduce((a, x) => a + x.ha * MACH[m][3], 0);
  const taskLabel = (x: Task) =>
    x.f >= 0
      ? `${t.field(x.f)} · ${x.p >= 0 ? t.prod[x.p].toLowerCase() : t.ops[x.op].toLowerCase()}`
      : t.ops[x.op];
  const issues = FIELDS.map((_, f) => issue(f)).filter((s): s is Scout => !!s);
  const unread = st.msgs.filter((m) => !m.ok).length;
  const curT = st.tasks.find((x) => x.id === openT);

  const muted = "text-[#8c968f]";
  const panel = "rounded-2xl border border-white/[0.06] bg-[#151b17]";
  const btn = "h-11 rounded-[10px] px-4 text-sm font-semibold";
  const primary = `${btn} bg-[#facc15] text-[#2a2200] disabled:opacity-40`;
  const ghost = `${btn} border border-white/20 hover:border-white/40 disabled:opacity-40`;
  const input =
    "h-11 min-w-0 rounded-lg border border-white/15 bg-[#0f1411] px-3 text-sm text-[#e7ece8] outline-none focus:border-[#facc15]";
  const jobCls = [
    "bg-[#facc15]/15 text-[#fde68a] border-[#facc15]/50",
    "bg-[#4ade80]/15 text-[#86efac] border-[#4ade80]/50",
    "bg-[#60a5fa]/15 text-[#bfdbfe] border-[#60a5fa]/50",
    "bg-[#60a5fa]/15 text-[#bfdbfe] border-[#60a5fa]/50",
    "border-dashed bg-white/[0.04] text-[#8c968f] border-white/20",
    "bg-[#60a5fa]/15 text-[#bfdbfe] border-[#60a5fa]/50",
  ];
  const photo = (src: string, cls: string, sizes: string, alt = "") => (
    <span className={`relative block shrink-0 overflow-hidden ${cls}`}>
      <Image
        src={`/demos/agro/${src}.jpg`}
        alt={alt}
        fill
        sizes={sizes}
        className="object-cover"
      />
    </span>
  );
  const dot = (c: string) => (
    <span
      className="inline-block size-2 shrink-0 rounded-full"
      style={{ background: c }}
      aria-hidden="true"
    />
  );
  const noteEl = note && (
    <p
      role="status"
      className="rounded-xl border border-[#4ade80]/40 bg-[#4ade80]/10 px-3 py-2 text-sm text-[#bbf7d0]"
    >
      ✓ {note}
    </p>
  );

  const recBox = (f: number, pr: number) => {
    const [, p, ds] = PROBS[pr];
    const q = ds * area(f);
    const a = avail(p);
    const rows: [string, string, boolean][] = [
      [t.recRows[0], `${t.prod[p]}, ${dose(p, ds)}`, false],
      [t.recRows[1], `${qty(p, q)} · ${t.avail(qty(p, a))}`, a < q],
      [t.recRows[2], usd(q * PROD[p][3]), false],
      [
        t.recRows[3],
        PROD[p][0] === 0 ? okDays || t.noWindow : t.anyWeather,
        false,
      ],
    ];
    return (
      <dl className="grid gap-1.5 text-sm">
        {rows.map(([k, v, bad]) => (
          <div
            key={k}
            className="flex justify-between gap-3 rounded-lg bg-white/[0.04] px-3 py-2"
          >
            <dt className={muted}>{k}</dt>
            <dd
              className={`text-right font-semibold ${bad ? "text-[#fca5a5]" : ""}`}
            >
              {v}
            </dd>
          </div>
        ))}
      </dl>
    );
  };
  const recAction = (s: Scout) => {
    const x = planned(s.f, PROBS[s.pr][1]);
    return x ? (
      <p className="text-sm text-[#86efac]">
        ✓ {t.plannedOn(t.mshort[x.m], range(x.d, x.len))}
      </p>
    ) : (
      <button
        type="button"
        onClick={() => openPlan(s)}
        className={`${primary} justify-self-start`}
      >
        {t.createTask}
      </button>
    );
  };

  const msgText = (m: Msg) => {
    if (m.k === 0) {
      const s = st.scouts.find((x) => x.id === m.s);
      if (!s) return "";
      const [th, p, ds] = PROBS[s.pr];
      return t.mThreshold(
        t.field(s.f),
        t.probs[s.pr],
        s.pct,
        th,
        t.prod[p],
        dose(p, ds),
        qty(p, ds * area(s.f)),
      );
    }
    if (m.k === 1) return t.mWindow(okDays, badDays);
    if (m.k === 2 && m.p !== undefined)
      return t.mLow(
        t.prod[m.p],
        qty(m.p, m.a ?? avail(m.p)),
        qty(m.p, PROD[m.p][2]),
      );
    const x = st.tasks.find((k) => k.id === m.task);
    if (!x) return "";
    return t.mDone(
      t.mshort[x.m],
      x.f >= 0 ? t.field(x.f) : t.ops[x.op],
      n(area(x.f), 0),
      x.p >= 0 ? `${t.prod[x.p].toLowerCase()} ${qty(x.p, need(x))}` : "",
    );
  };

  // Огляд: усі числа - з тих самих st, issue, pending, low, що й інші вкладки
  const todayJobs = pending.filter((x) => x.d <= TODAY && TODAY < x.d + x.len);
  const repairJobs = pending.filter((x) => st.mst[x.m] === 2);
  const noTask = issues.filter((s) => !planned(s.f, PROBS[s.pr][1]));
  const sprayLeft = WX.map((_, d) => d).filter((d) => d >= TODAY && sprayOk(d));
  const whyNot = (d: number) =>
    sprayOk(d) ? "" : WX[d][1] ? t.rain(WX[d][1]) : t.windB(WX[d][0]);
  const lows = PROD.map((_, p) => p).filter(low);
  const lowNames = lows.map((p) => t.prod[p]).join(", ");
  const doneHa = st.tasks
    .filter((x) => x.f >= 0 && x.op <= 2)
    .reduce((a, x) => a + x.ha, 0); // оброблено за тиждень: поля, без огляду дроном і ТО
  const lastScout = (f: number) =>
    st.scouts.filter((x) => x.f === f).sort(latest)[0];
  const stale = FIELDS.map((_, f) => f).filter((f) => {
    const s = lastScout(f);
    return (
      !s || (Date.parse(day(TODAY)) - Date.parse(s.d)) / 864e5 > SCOUT_DAYS
    );
  });
  const attention = [
    noTask.length
      ? {
          k: "task",
          red: true,
          go: () => go(3),
          txt: t.attNoTask(t.fieldsN(noTask.length)),
        }
      : null,
    repairJobs.length
      ? {
          k: "rep",
          red: true,
          go: () => go(5),
          txt: t.attRepair(t.tasksN(repairJobs.length)),
        }
      : null,
    ...lows.map((p) => ({
      k: `low${p}`,
      red: true,
      go: () => {
        go(4);
        setRf({ p, q: "" });
      },
      txt: t.attLow(t.prod[p], qty(p, avail(p))),
    })),
    stale.length
      ? {
          k: "stale",
          red: false,
          go: () => go(2),
          txt: t.attStale(t.fieldsN(stale.length)),
        }
      : null,
    unread
      ? { k: "unread", red: false, go: () => go(6), txt: t.attUnread(unread) }
      : null,
  ].filter((x) => x !== null);
  const crops = t.crops.map((name, c) => ({
    name,
    ha: FIELDS.reduce((a, [k, h]) => a + (k === c ? h : 0), 0),
    bad: FIELDS.reduce((a, [k, h], f) => a + (k === c && issue(f) ? h : 0), 0),
  }));
  const ovKpi = [
    `${issues.length} / ${FIELDS.length}`,
    String(pending.length),
    `${sprayLeft.length} / ${DAYS - TODAY}`,
    String(lows.length),
  ];
  const ovSub = [
    t.ovSub0(noTask.length),
    t.ovSub1(todayJobs.length, repairJobs.length),
    t.ovSub2(whyNot(TODAY)),
    t.ovSub3(lowNames),
  ];
  const overview = (
    <>
      <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {t.ovKpi.map((k, i) => (
          <div key={k} className={`${panel} min-w-0 px-4 py-3`}>
            <dt className={`text-xs ${muted}`}>{k}</dt>
            <dd
              className={`mt-0.5 text-2xl font-semibold tabular-nums ${(i === 0 && issues.length) || (i === 3 && lows.length) ? "text-[#fca5a5]" : ""}`}
            >
              {ovKpi[i]}
            </dd>
            <dd className={`text-xs ${muted}`}>{ovSub[i]}</dd>
          </div>
        ))}
      </dl>
      <section className={`${panel} p-4 sm:p-5`} aria-label={t.fieldsTitle}>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">{t.fieldsTitle}</h2>
          <p className={`text-xs ${muted}`}>{t.fieldsNote}</p>
        </div>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {FIELDS.map(([crop, ha], f) => {
            const s = statusOf(f);
            const sc = lastScout(f);
            const nx = pending
              .filter((x) => x.f === f)
              .sort((a, b) => a.d - b.d)[0];
            return (
              <li key={f} className="min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setFsel(f);
                    setFf(0);
                    go(1);
                  }}
                  className={`flex min-h-11 w-full items-center gap-3 rounded-xl border bg-white/[0.03] p-2 text-left hover:bg-white/[0.06] ${issue(f) ? "border-[#f87171]/40" : "border-white/[0.06]"}`}
                >
                  {photo(CROP_PHOTO[crop], "h-16 w-16 rounded-lg", "64px")}
                  <span className="grid min-w-0 flex-1 gap-0.5 text-xs">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-2">
                      <b className="text-sm">{t.field(f)}</b>
                      <span
                        className={`whitespace-nowrap tabular-nums ${muted}`}
                      >
                        {ha} {t.ha}
                      </span>
                    </span>
                    <span className={muted}>
                      {t.crops[crop]} · {t.stages[crop]}
                    </span>
                    <span className="flex items-center gap-1.5">
                      {dot(s.c)}
                      {s.txt} ·{" "}
                      <span className={muted}>
                        {sc ? t.lastScout(date(sc.d)) : t.neverScout}
                      </span>
                    </span>
                    <span className={nx ? "text-[#fde68a]" : muted}>
                      {nx
                        ? t.nextWork(
                            `${t.ops[nx.op].toLowerCase()}, ${range(nx.d, nx.len)}`,
                          )
                        : t.noWork}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[repeat(3,minmax(0,1fr))]">
        <section
          className={`${panel} min-w-0 p-4 sm:p-5`}
          aria-label={t.attention}
        >
          <h2 className="font-semibold">{t.attention}</h2>
          {attention.length ? (
            <ul className="mt-3 grid grid-cols-1 gap-2">
              {attention.map((a) => (
                <li key={a.k}>
                  <button
                    type="button"
                    onClick={a.go}
                    className="flex min-h-11 w-full items-center gap-3 rounded-xl bg-white/[0.04] px-3.5 py-2.5 text-left text-[13px] font-medium hover:bg-white/[0.07]"
                  >
                    {dot(a.red ? "#f87171" : "#facc15")}
                    <span className="min-w-0 flex-1">{a.txt}</span>
                    <span aria-hidden="true" className={muted}>
                      →
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-[#86efac]">✓ {t.allClear}</p>
          )}
        </section>
        <section
          className={`${panel} min-w-0 p-4 sm:p-5`}
          aria-label={t.cropTitle}
        >
          <h2 className="font-semibold">{t.cropTitle}</h2>
          <p className={`mt-1 text-xs ${muted}`}>{t.cropSub(n(AREA, 0))}</p>
          <span
            className="mt-4 flex h-4 overflow-hidden rounded-full bg-white/[0.06]"
            role="img"
            aria-label={crops
              .map((c) => `${c.name} ${c.ha} ${t.ha}`)
              .join(", ")}
          >
            {crops.map((c, i) => (
              <span
                key={c.name}
                className="h-full border-r-2 border-[#151b17] last:border-0"
                style={{
                  width: `${(c.ha / AREA) * 100}%`,
                  background: CROP_C[i],
                }}
              />
            ))}
          </span>
          <ul className="mt-4 grid grid-cols-1 gap-2.5 text-[13px]">
            {crops.map((c, i) => (
              <li key={c.name} className="grid min-w-0 gap-0.5">
                <span className="flex min-w-0 flex-wrap items-center gap-x-2">
                  <span
                    aria-hidden="true"
                    className="size-2.5 shrink-0 rounded-sm"
                    style={{ background: CROP_C[i] }}
                  />
                  <span className="min-w-0 flex-1">{c.name}</span>
                  <b className="whitespace-nowrap tabular-nums">
                    {n(c.ha, 0)} {t.ha}
                  </b>
                  <span
                    className={`w-10 text-right text-xs tabular-nums ${muted}`}
                  >
                    {Math.round((c.ha / AREA) * 100)}%
                  </span>
                </span>
                {c.bad > 0 && (
                  <span className="pl-[18px] text-xs text-[#fca5a5]">
                    {t.cropIssue(`${n(c.bad, 0)} ${t.ha}`)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
        <section
          className={`${panel} min-w-0 p-4 sm:p-5`}
          aria-label={t.report}
        >
          <h2 className="font-semibold">{t.report}</h2>
          <p className={`mt-1 text-xs ${muted}`}>{t.reportSub}</p>
          <div className="mt-3 grid gap-1 rounded-2xl rounded-tl-sm bg-[#1c2420] px-4 py-3 text-[13px] leading-relaxed">
            <p className="font-semibold text-[#facc15]">{t.agentTitle}</p>
            <p>
              {t.rep.today(
                dayL(TODAY),
                t.tasksN(todayJobs.length),
                pending.length,
              )}
            </p>
            <p>
              {t.rep.spray(
                whyNot(TODAY),
                sprayLeft.map((d) => t.wd[d]).join(", "),
              )}
            </p>
            <p>
              {t.rep.issues(
                t.fieldsN(issues.length),
                issues
                  .map(
                    (s) => `${t.field(s.f)} (${t.probs[s.pr].toLowerCase()})`,
                  )
                  .join(", "),
              )}
            </p>
            <p>{t.rep.done(n(doneHa, 0))}</p>
            <p>{t.rep.stock(lowNames)}</p>
            <p className={`text-right text-[11px] ${muted}`}>06:00</p>
          </div>
        </section>
      </div>
    </>
  );

  return (
    <div className="min-h-svh bg-[#0f1411] text-[#e7ece8]">
      <div className="flex items-center gap-3 bg-[#facc15] px-4 py-2 text-sm font-medium text-[#2a2200] sm:px-6">
        <span>{t.demoBar}</span>
        <Link
          href="/cases"
          className="ml-auto inline-flex min-h-10 items-center underline-offset-4 hover:underline"
        >
          ← {t.site}
        </Link>
      </div>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-4 sm:px-6">
        <div>
          <h1 className="font-semibold">{t.brand}</h1>
          <p className={`text-xs ${muted}`}>{t.sub(n(AREA, 0))}</p>
        </div>
        <ul className="flex flex-wrap gap-1.5" aria-label={t.planNote}>
          {WX.map(([w, r], d) => (
            <li
              key={d}
              className={`min-w-[52px] rounded-[10px] border px-2 py-1.5 text-center text-xs ${sprayOk(d) ? "border-[#4ade80]/50 bg-[#4ade80]/[0.07]" : "border-white/[0.07] bg-[#171e19] opacity-90"}`}
            >
              <span className={d === TODAY ? "text-[#facc15]" : muted}>
                {t.wd[d]}
              </span>
              <b className="block font-semibold">
                {r ? t.rainB : `${w} ${t.ms}`}
              </b>
            </li>
          ))}
        </ul>
      </header>
      <nav
        aria-label={t.brand}
        className="flex flex-wrap gap-1 px-4 pt-4 sm:px-6"
      >
        {t.tabs.map((x, i) => (
          <button
            key={x}
            type="button"
            aria-current={tab === i ? "page" : undefined}
            onClick={() => go(i)}
            className={`flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-4 text-sm font-medium ${tab === i ? "bg-[#facc15] text-[#2a2200]" : `${muted} hover:text-white`}`}
          >
            {x}
            {i === 1 && issues.length > 0 && dot("#f87171")}
            {i === 4 && PROD.some((_, p) => low(p)) && dot("#f87171")}
            {i === 6 && unread > 0 && (
              <span className="rounded-full bg-[#f87171] px-1.5 text-[11px] font-semibold text-[#2a0a0a]">
                {unread}
              </span>
            )}
          </button>
        ))}
      </nav>

      <main className="grid grid-cols-[minmax(0,1fr)] gap-5 p-4 sm:p-6">
        {tab === 0 && overview}
        {tab === 1 && (
          <>
            <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
              <section
                className="grid content-start gap-2"
                aria-label={t.tabs[1]}
              >
                <div className="flex gap-1.5">
                  {t.fFilter.map((x, i) => (
                    <button
                      key={x}
                      type="button"
                      aria-pressed={ff === i}
                      onClick={() => setFf(i)}
                      className="h-10 rounded-full border border-white/15 px-3.5 text-sm aria-pressed:border-[#facc15] aria-pressed:bg-[#facc15] aria-pressed:text-[#2a2200]"
                    >
                      {x}
                      {i === 1 && ` · ${issues.length}`}
                    </button>
                  ))}
                </div>
                <ul className="grid gap-1.5">
                  {FIELDS.map(([crop, ha], f) => {
                    if (ff === 1 && !issue(f)) return null;
                    const s = statusOf(f);
                    return (
                      <li key={f}>
                        <button
                          type="button"
                          aria-current={fsel === f ? "true" : undefined}
                          onClick={() => setFsel(f)}
                          className={`${panel} flex w-full items-center gap-3 p-2 text-left aria-[current]:border-[#facc15]/60 aria-[current]:bg-white/[0.05]`}
                        >
                          {photo(
                            CROP_PHOTO[crop],
                            "h-11 w-14 rounded-lg",
                            "56px",
                          )}
                          <span className="min-w-0">
                            <b className="block text-sm">
                              {t.field(f)} · {t.crops[crop]}
                            </b>
                            <span
                              className={`flex items-center gap-1.5 text-xs ${muted}`}
                            >
                              {dot(s.c)}
                              {s.txt} · {ha} {t.ha}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>

              {(() => {
                const [crop, ha] = FIELDS[fsel];
                const s = issue(fsel);
                const stt = statusOf(fsel);
                const ft = pending.filter((x) => x.f === fsel);
                const hist = [
                  ...st.ops
                    .filter((o) => o.f === fsel)
                    .map((o) => ({
                      d: o.d,
                      txt: `${t.ops[o.op]}${o.p >= 0 ? ` · ${t.prod[o.p].toLowerCase()} ${dose(o.p, o.dose)}` : ""} · ${n(o.ha, 0)} ${t.ha}`,
                    })),
                  ...st.scouts
                    .filter((x) => x.f === fsel)
                    .map((x) => ({
                      d: x.d,
                      txt: t.scoutLine(
                        t.probs[x.pr],
                        x.pct,
                        x.pts,
                        t.agros[x.by],
                      ),
                    })),
                ].sort((a, b) => b.d.localeCompare(a.d));
                return (
                  <section
                    className={`${panel} grid content-start gap-4 p-4 sm:p-5`}
                    aria-label={t.field(fsel)}
                  >
                    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                      {photo(
                        s?.ph ? "scout" : CROP_PHOTO[crop],
                        "aspect-[16/10] w-full rounded-xl",
                        "(max-width: 768px) 100vw, 400px",
                        t.crops[crop],
                      )}
                      <div className="grid content-start gap-2">
                        <h2 className="text-lg font-semibold">
                          {t.field(fsel)} · {t.crops[crop]}
                        </h2>
                        <dl className="grid gap-1.5 text-sm">
                          {[t.crops[crop], `${ha} ${t.ha}`, t.stages[crop]].map(
                            (v, i) => (
                              <div
                                key={i}
                                className="flex justify-between gap-3 rounded-lg bg-white/[0.04] px-3 py-2"
                              >
                                <dt className={muted}>{t.meta[i]}</dt>
                                <dd className="font-semibold">{v}</dd>
                              </div>
                            ),
                          )}
                          <div className="flex justify-between gap-3 rounded-lg bg-white/[0.04] px-3 py-2">
                            <dt className={muted}>{t.meta[3]}</dt>
                            <dd className="flex items-center gap-1.5 font-semibold">
                              {dot(stt.c)}
                              {stt.txt}
                            </dd>
                          </div>
                        </dl>
                        <button
                          type="button"
                          onClick={() => {
                            setSf({ ...SF0, f: fsel });
                            setSaved(null);
                            go(2);
                          }}
                          className={`${ghost} justify-self-start`}
                        >
                          {t.newScout}
                        </button>
                      </div>
                    </div>
                    {s && (
                      <div className="grid gap-3 rounded-xl border border-[#f87171]/40 bg-[#f87171]/[0.07] p-3">
                        <p className="text-sm">
                          <b>{t.overYes}.</b> {t.probs[s.pr]} ·{" "}
                          {t.over(s.pct, PROBS[s.pr][0])} · {date(s.d)}, {s.tm}
                        </p>
                        <h3 className="font-semibold">{t.recTitle}</h3>
                        {recBox(fsel, s.pr)}
                        {recAction(s)}
                      </div>
                    )}
                    <section aria-label={t.tasksL}>
                      <h3 className="mb-1.5 font-semibold">{t.tasksL}</h3>
                      <ul className="grid gap-1.5 text-sm">
                        {ft.length === 0 && (
                          <li className={muted}>{t.noTasks}</li>
                        )}
                        {ft.map((x) => (
                          <li key={x.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenT(x.id);
                                setErr("");
                              }}
                              className="flex min-h-11 w-full flex-wrap items-center gap-x-3 rounded-lg bg-white/[0.04] px-3 py-1.5 text-left hover:bg-white/[0.07]"
                            >
                              <span className="mr-auto">
                                {t.ops[x.op]}
                                {x.p >= 0
                                  ? ` · ${t.prod[x.p].toLowerCase()}`
                                  : ""}
                              </span>
                              <span className={muted}>
                                {t.mshort[x.m]} · {range(x.d, x.len)}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </section>
                    <section aria-label={t.history}>
                      <h3 className="mb-1.5 font-semibold">{t.history}</h3>
                      <ol className="grid gap-1 border-l border-white/10 pl-3 text-sm">
                        {hist.map((h, i) => (
                          <li key={i} className="py-1">
                            <span className={`mr-2 text-xs ${muted}`}>
                              {date(h.d)}
                            </span>
                            {h.txt}
                          </li>
                        ))}
                      </ol>
                    </section>
                  </section>
                );
              })()}
            </div>
          </>
        )}

        {tab === 2 && (
          <div className="grid gap-5 lg:grid-cols-2">
            <form
              className={`${panel} grid content-start gap-3 p-4 sm:p-5`}
              aria-label={t.sForm}
              onSubmit={(e) => {
                e.preventDefault();
                saveScout();
              }}
            >
              <h2 className="font-semibold">{t.sForm}</h2>
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="grid gap-1 text-xs">
                  {t.sField}
                  <select
                    value={sf.f}
                    onChange={(e) => {
                      setSf({ ...sf, f: Number(e.target.value) });
                      setSaved(null);
                    }}
                    className={input}
                  >
                    {FIELDS.map(([c, ha], f) => (
                      <option key={f} value={f}>
                        {t.field(f)} · {t.crops[c]} · {ha} {t.ha}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-xs">
                  {t.sProb}
                  <select
                    value={sf.pr}
                    onChange={(e) => {
                      setSf({ ...sf, pr: Number(e.target.value) });
                      setSaved(null);
                    }}
                    className={input}
                  >
                    {t.probs.map((p, i) => (
                      <option key={p} value={i}>
                        {p}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-xs">
                  {t.sPct}
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={100}
                    value={sf.pct}
                    placeholder="15"
                    onChange={(e) => {
                      setSf({ ...sf, pct: e.target.value });
                      setSaved(null);
                    }}
                    className={input}
                  />
                </label>
                <label className="grid gap-1 text-xs">
                  {t.sPts}
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={30}
                    value={sf.pts}
                    onChange={(e) => setSf({ ...sf, pts: e.target.value })}
                    className={input}
                  />
                </label>
              </div>
              <label className="flex min-h-10 items-center gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={sf.ph}
                  onChange={(e) => setSf({ ...sf, ph: e.target.checked })}
                  className="size-4 accent-[#facc15]"
                />
                {t.sPhoto}
              </label>
              {sf.ph &&
                photo(
                  "scout",
                  "aspect-[16/10] w-full rounded-xl",
                  "(max-width: 1024px) 100vw, 600px",
                  t.sPhotoOn,
                )}
              <div aria-live="polite" className="grid gap-3">
                {sValid && (
                  <>
                    <p
                      className={`rounded-xl border p-3 text-sm ${sOver ? "border-[#f87171]/40 bg-[#f87171]/[0.07]" : "border-[#4ade80]/40 bg-[#4ade80]/[0.07]"}`}
                    >
                      <b>{sOver ? t.overYes : t.overNo}.</b>{" "}
                      {t.over(pctN, PROBS[sf.pr][0])}
                    </p>
                    {sOver && (
                      <>
                        <h3 className="font-semibold">{t.recTitle}</h3>
                        {recBox(sf.f, sf.pr)}
                      </>
                    )}
                  </>
                )}
                {savedS && (
                  <div
                    role="status"
                    className="grid gap-2 rounded-xl bg-white/[0.04] p-3 text-sm"
                  >
                    <p className="text-[#86efac]">
                      ✓ {t.sSaved(t.field(savedS.f))}
                      {issue(savedS.f)?.id === savedS.id
                        ? ` · ${statusOf(savedS.f).txt}`
                        : ""}
                    </p>
                    {issue(savedS.f)?.id === savedS.id && recAction(savedS)}
                  </div>
                )}
              </div>
              <button
                type="submit"
                disabled={!sValid}
                className={`${primary} justify-self-start`}
              >
                {t.sSave}
              </button>
            </form>

            <section className="grid content-start gap-2" aria-label={t.sList}>
              <h2 className="font-semibold">{t.sList}</h2>
              <ul className="grid gap-2">
                {[...st.scouts].sort(latest).map((s) => {
                  const over = s.pct >= PROBS[s.pr][0];
                  const open = issue(s.f)?.id === s.id;
                  return (
                    <li
                      key={s.id}
                      className={`${panel} flex flex-wrap items-center gap-3 p-3`}
                    >
                      {photo(
                        s.ph ? "scout" : CROP_PHOTO[FIELDS[s.f][0]],
                        "h-14 w-20 rounded-lg",
                        "80px",
                      )}
                      <span className="min-w-0 flex-1 basis-40">
                        <b className="block text-sm">
                          {t.field(s.f)} · {t.probs[s.pr]}
                        </b>
                        <span className={`text-xs ${muted}`}>
                          {t.sMeta(
                            `${date(s.d)}, ${s.tm}`,
                            t.agros[s.by],
                            s.pts,
                          )}
                        </span>
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs ${over ? "bg-[#f87171]/15 text-[#fca5a5]" : "bg-[#4ade80]/15 text-[#86efac]"}`}
                      >
                        {t.over(s.pct, PROBS[s.pr][0])}
                      </span>
                      <span className="flex w-full flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setFsel(s.f);
                            go(1);
                          }}
                          className={ghost}
                        >
                          {t.openField}
                        </button>
                        {open && !planned(s.f, PROBS[s.pr][1]) && (
                          <button
                            type="button"
                            onClick={() => openPlan(s)}
                            className={primary}
                          >
                            {t.createTask}
                          </button>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        )}

        {tab === 3 && (
          <>
            {noteEl}
            <section className={`${panel} p-4`} aria-label={t.planTitle}>
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-semibold">{t.planTitle}</h2>
                <p className={`text-xs ${muted}`}>{t.planNote}</p>
              </div>
              <div className={`mb-3 flex flex-wrap gap-3 text-xs ${muted}`}>
                {t.legend.map((l, i) => (
                  <span key={l} className="flex items-center gap-1.5">
                    <span
                      className={`size-2.5 rounded-sm border ${jobCls[[0, 1, 2, 4][i]]}`}
                    />
                    {l}
                  </span>
                ))}
              </div>
              {/* Телефон: список по днях замість діаграми, яку довелося б гортати вбік */}
              <ul className="grid gap-2 md:hidden">
                {WX.map(([w, r], d) => {
                  const jobs = st.tasks.filter(
                    (x) => d >= x.d && d < x.d + x.len,
                  );
                  return (
                    <li
                      key={d}
                      className="grid grid-cols-[64px_minmax(0,1fr)] gap-3 border-b border-white/[0.05] pb-2 last:border-0"
                    >
                      <span className="text-xs">
                        <b
                          className={`block font-semibold ${d === TODAY ? "text-[#facc15]" : ""}`}
                        >
                          {dayL(d)}
                        </b>
                        <span
                          className={
                            sprayOk(d) ? "text-[#86efac]" : "text-[#fca5a5]"
                          }
                        >
                          {r ? t.rain(r) : `${w} ${t.ms}`}
                        </span>
                      </span>
                      <span className="grid min-w-0 gap-1.5">
                        {jobs.length === 0 && (
                          <span className={`py-2 text-xs ${muted}`}>-</span>
                        )}
                        {jobs.map((x) => (
                          <button
                            key={x.id}
                            type="button"
                            onClick={() => {
                              setOpenT(x.id);
                              setErr("");
                            }}
                            className={`min-h-10 rounded-md border px-2 py-1 text-left text-xs ${jobCls[x.op]} ${x.done ? "opacity-75" : ""} ${!x.done && st.mst[x.m] === 2 ? "ring-1 ring-[#f87171]" : ""}`}
                          >
                            {x.done ? "✓ " : ""}
                            <b className="font-semibold">
                              {t.mshort[x.m]}
                            </b> · {taskLabel(x)}
                          </button>
                        ))}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <div className="hidden overflow-x-auto md:block">
                <div className="grid min-w-[720px] grid-cols-[120px_minmax(0,1fr)]">
                  <span />
                  <div className="grid grid-cols-7 border-b border-white/[0.07] text-center text-[11px]">
                    {WX.map(([w, r], d) => (
                      <div key={d} className="py-1.5">
                        <b
                          className={`font-semibold ${d === TODAY ? "text-[#facc15]" : ""}`}
                        >
                          {dayL(d)}
                        </b>
                        <span
                          className={`block ${sprayOk(d) ? "text-[#86efac]" : "text-[#fca5a5]"}`}
                        >
                          {r ? t.rain(r) : `${w} ${t.ms}`}
                        </span>
                      </div>
                    ))}
                  </div>
                  {MACH.map((mc, m) => (
                    <div key={m} className="contents">
                      <div className="flex items-center border-b border-white/[0.05] py-2 pr-2 text-xs">
                        <span>
                          <b className="block">{t.mshort[m]}</b>
                          <span
                            className={
                              st.mst[m] === 2 ? "text-[#fca5a5]" : muted
                            }
                          >
                            {t.mst[st.mst[m]]}
                          </span>
                        </span>
                      </div>
                      <div className="relative h-14 border-b border-white/[0.05]">
                        {mc[1] === 0 &&
                          WX.map(
                            (_, d) =>
                              !sprayOk(d) && (
                                <span
                                  key={d}
                                  className="absolute inset-y-0 bg-[#f87171]/[0.07]"
                                  style={{
                                    left: `${(d / DAYS) * 100}%`,
                                    width: `${100 / DAYS}%`,
                                  }}
                                />
                              ),
                          )}
                        {st.tasks
                          .filter((x) => x.m === m)
                          .map((x) => (
                            <button
                              key={x.id}
                              type="button"
                              onClick={() => {
                                setOpenT(x.id);
                                setErr("");
                              }}
                              title={taskLabel(x)}
                              className={`absolute top-2 h-10 truncate rounded-md border px-2 text-left text-[11px] hover:brightness-125 ${jobCls[x.op]} ${x.done ? "opacity-50" : ""} ${!x.done && st.mst[m] === 2 ? "ring-1 ring-[#f87171]" : ""}`}
                              style={{
                                left: `calc(${(x.d / DAYS) * 100}% + 2px)`,
                                width: `calc(${(x.len / DAYS) * 100}% - 4px)`,
                              }}
                            >
                              {x.done ? "✓ " : ""}
                              {taskLabel(x)}
                            </button>
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
            <section className="grid gap-2" aria-label={t.recsTitle}>
              <h2 className="font-semibold">{t.recsTitle}</h2>
              {issues.filter((s) => !planned(s.f, PROBS[s.pr][1])).length ===
                0 && <p className={`text-sm ${muted}`}>{t.noRecs}</p>}
              <ul className="grid gap-2 md:grid-cols-2">
                {issues
                  .filter((s) => !planned(s.f, PROBS[s.pr][1]))
                  .map((s) => {
                    const [, p, ds] = PROBS[s.pr];
                    return (
                      <li
                        key={s.id}
                        className={`${panel} flex flex-wrap items-center gap-3 p-3`}
                      >
                        <span className="mr-auto min-w-0">
                          <b className="block text-sm">
                            {t.field(s.f)} · {t.probs[s.pr]}
                          </b>
                          <span className={`text-xs ${muted}`}>
                            {t.prod[p]} {dose(p, ds)} · {qty(p, ds * area(s.f))}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => openPlan(s)}
                          className={primary}
                        >
                          {t.createTask}
                        </button>
                      </li>
                    );
                  })}
              </ul>
            </section>
          </>
        )}

        {tab === 4 && (
          <>
            {noteEl}
            <section
              className={`${panel} grid gap-3 p-4`}
              aria-label={t.tabs[4]}
            >
              <div className="overflow-x-auto">
                <table className="w-full text-[13px] sm:min-w-[640px]">
                  <thead>
                    <tr className={`text-left text-xs ${muted}`}>
                      {t.stockCols.map((c, i) => (
                        <th
                          key={c}
                          scope="col"
                          className={`border-b border-white/[0.07] py-2 font-medium ${i ? "pl-3 text-right" : ""} ${i === 2 || i >= 4 ? "hidden sm:table-cell" : ""}`}
                        >
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {PROD.map(([kind, , min, price], p) => (
                      <tr
                        key={p}
                        className="border-b border-white/[0.05] last:border-0"
                      >
                        <td className="py-2.5">
                          <b>{t.prod[p]}</b>{" "}
                          <span className={`text-xs ${muted}`}>
                            {t.prodKind[kind]}
                          </span>
                          {low(p) && (
                            <span className="ml-2 rounded-full bg-[#f87171]/15 px-2 py-0.5 text-[11px] text-[#fca5a5]">
                              {t.lowBadge}
                            </span>
                          )}
                        </td>
                        <td className="text-right whitespace-nowrap tabular-nums">
                          {qty(p, st.stock[p])}
                        </td>
                        <td
                          className={`hidden text-right tabular-nums sm:table-cell ${muted}`}
                        >
                          {qty(p, reserved(p))}
                        </td>
                        <td
                          className={`text-right font-semibold whitespace-nowrap tabular-nums ${low(p) ? "text-[#fca5a5]" : ""}`}
                        >
                          {qty(p, avail(p))}
                        </td>
                        <td
                          className={`hidden text-right tabular-nums sm:table-cell ${muted}`}
                        >
                          {qty(p, min)}
                        </td>
                        <td className="hidden text-right tabular-nums sm:table-cell">
                          {usd(st.stock[p] * price)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className={`text-xs ${muted}`}>{t.stockNote}</p>
            </section>
            <div className="grid gap-5 lg:grid-cols-2">
              <form
                className={`${panel} grid content-start gap-3 p-4`}
                aria-label={t.recvTitle}
                onSubmit={(e) => {
                  e.preventDefault();
                  receive();
                }}
              >
                <h2 className="font-semibold">{t.recvTitle}</h2>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="grid gap-1 text-xs">
                    {t.recvProd}
                    <select
                      value={rf.p}
                      onChange={(e) =>
                        setRf({ ...rf, p: Number(e.target.value) })
                      }
                      className={input}
                    >
                      {t.prod.map((x, i) => (
                        <option key={x} value={i}>
                          {x}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1 text-xs">
                    {t.recvQty}, {t.units[PROD[rf.p][1]]}
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      value={rf.q}
                      onChange={(e) => setRf({ ...rf, q: e.target.value })}
                      className={input}
                    />
                  </label>
                </div>
                {Number(rf.q) > 0 && (
                  <p className={`text-sm ${muted}`}>
                    {usd(Number(rf.q) * PROD[rf.p][3])}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={!(Number(rf.q) > 0)}
                  className={`${primary} justify-self-start`}
                >
                  {t.recvBtn}
                </button>
              </form>
              <section
                className={`${panel} grid content-start gap-2 p-4`}
                aria-label={t.logTitle}
              >
                <h2 className="font-semibold">{t.logTitle}</h2>
                <ul className="grid gap-1 text-sm">
                  {[
                    ...st.ops
                      .filter((o) => o.p >= 0)
                      .map((o) => ({
                        d: o.d,
                        out: true,
                        txt: `${t.prod[o.p]} ${qty(o.p, o.dose * o.ha)} · ${t.field(o.f)}`,
                      })),
                    ...st.recv.map((r) => ({
                      d: r.d,
                      out: false,
                      txt: `${t.prod[r.p]} +${qty(r.p, r.q)}`,
                    })),
                  ]
                    .sort((a, b) => b.d.localeCompare(a.d))
                    .map((r, i) => (
                      <li
                        key={i}
                        className="flex flex-wrap gap-x-3 rounded-lg bg-white/[0.04] px-3 py-2"
                      >
                        <span className={`w-14 text-xs leading-5 ${muted}`}>
                          {date(r.d)}
                        </span>
                        <span
                          className={`w-24 text-xs leading-5 ${r.out ? "text-[#fde68a]" : "text-[#86efac]"}`}
                        >
                          {r.out ? t.logOut : t.logIn}
                        </span>
                        <span>{r.txt}</span>
                      </li>
                    ))}
                </ul>
              </section>
            </div>
          </>
        )}

        {tab === 5 && (
          <>
            {noteEl}
            {err && (
              <p role="alert" className="text-sm text-[#fca5a5]">
                {err}
              </p>
            )}
            <ul
              className="grid gap-3 md:grid-cols-2 xl:grid-cols-3"
              aria-label={t.tabs[5]}
            >
              {MACH.map(([ph, , rate, fl], m) => {
                const cur = pending
                  .filter((x) => x.m === m)
                  .sort((a, b) => a.d - b.d)[0];
                const toMove = pending.filter((x) => x.m === m).length;
                return (
                  <li
                    key={m}
                    className={`${panel} grid content-start gap-3 p-4`}
                  >
                    <div className="flex items-center gap-3">
                      {ph ? (
                        photo(ph, "h-14 w-20 rounded-lg", "80px")
                      ) : (
                        <span
                          className="grid h-14 w-20 shrink-0 place-items-center rounded-lg bg-white/[0.05] text-xs text-[#8c968f]"
                          aria-hidden="true"
                        >
                          {t.mshort[m]}
                        </span>
                      )}
                      <span className="min-w-0">
                        <b className="block">{t.mach[m]}</b>
                        <span className={`text-xs ${muted}`}>
                          {t.mOperator}: {t.operators[m]}
                          {rate ? ` · ${rate} ${t.perDay}` : ""}
                        </span>
                      </span>
                    </div>
                    <div
                      role="group"
                      aria-label={t.meta[3]}
                      className="flex flex-wrap gap-1.5"
                    >
                      {t.mst.map((x, i) => (
                        <button
                          key={x}
                          type="button"
                          aria-pressed={st.mst[m] === i}
                          onClick={() =>
                            put({
                              mst: st.mst.map((v, k) => (k === m ? i : v)),
                            })
                          }
                          className={`h-10 rounded-full border border-white/15 px-3 text-xs aria-pressed:font-semibold ${i === 2 ? "aria-pressed:border-[#f87171] aria-pressed:bg-[#f87171]/20 aria-pressed:text-[#fecaca]" : "aria-pressed:border-[#facc15] aria-pressed:bg-[#facc15] aria-pressed:text-[#2a2200]"}`}
                        >
                          {x}
                        </button>
                      ))}
                    </div>
                    {st.mst[m] === 2 && toMove > 0 && (
                      <p className="text-sm text-[#fca5a5]">
                        {t.mRepair(toMove)}
                      </p>
                    )}
                    <div className="grid gap-2 rounded-xl bg-white/[0.04] p-3 text-sm">
                      <p className={`text-xs ${muted}`}>{t.mCur}</p>
                      {cur ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenT(cur.id);
                              setErr("");
                            }}
                            className="min-h-10 text-left font-semibold underline-offset-4 hover:underline"
                          >
                            {taskLabel(cur)} · {range(cur.d, cur.len)}
                          </button>
                          {cur.f >= 0 ? (
                            <>
                              <div className="flex justify-between text-xs">
                                <span className={muted}>{t.tdRows[3]}</span>
                                <span className="tabular-nums">
                                  {t.mProg(n(cur.ha, 0), n(area(cur.f), 0))}
                                </span>
                              </div>
                              <span className="block h-1.5 rounded-full bg-white/[0.08]">
                                <span
                                  className="block h-full rounded-full bg-[#facc15]"
                                  style={{
                                    width: `${(cur.ha / area(cur.f)) * 100}%`,
                                  }}
                                />
                              </span>
                              <form
                                className="flex gap-2"
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  addHa(cur);
                                }}
                              >
                                <label className="grid min-w-0 flex-1 gap-1 text-xs">
                                  {t.mShift}
                                  <input
                                    type="number"
                                    inputMode="decimal"
                                    min={0}
                                    value={shift[cur.id] ?? ""}
                                    onChange={(e) =>
                                      setShift({
                                        ...shift,
                                        [cur.id]: e.target.value,
                                      })
                                    }
                                    className={input}
                                  />
                                </label>
                                <button
                                  type="submit"
                                  disabled={!(Number(shift[cur.id]) > 0)}
                                  className={`${ghost} self-end`}
                                >
                                  {t.mAdd}
                                </button>
                              </form>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => doneTask(cur.id)}
                              className={`${ghost} justify-self-start`}
                            >
                              {t.mFinish}
                            </button>
                          )}
                        </>
                      ) : (
                        <p className={muted}>{t.mNone}</p>
                      )}
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className={muted}>{t.mFuel}</span>
                      <b className="tabular-nums">
                        {fl || MACH[m][4]
                          ? `${n(fuel(m), 0)} ${t.units[0]}`
                          : t.electric}
                      </b>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {tab === 6 && (
          <section
            className={`${panel} mx-auto grid w-full max-w-xl overflow-hidden`}
            aria-label={t.agentTitle}
          >
            <div className="flex items-center gap-3 border-b border-white/[0.07] px-4 py-3">
              <span
                className="grid size-10 place-items-center rounded-full bg-[#facc15] text-sm font-bold text-[#2a2200]"
                aria-hidden="true"
              >
                {t.brand[0]}
              </span>
              <span>
                <b className="block text-sm">{t.agentTitle}</b>
                <span className={`text-xs ${muted}`}>{t.agentSub}</span>
              </span>
            </div>
            <ol className="grid gap-3 bg-[#0f1411]/60 p-4">
              {st.msgs.map((m) => {
                const s =
                  m.k === 0 ? st.scouts.find((x) => x.id === m.s) : undefined;
                return (
                  <li
                    key={m.id}
                    className="grid max-w-[92%] gap-2 rounded-2xl rounded-tl-sm bg-[#1c2420] p-3 text-sm"
                  >
                    {s?.ph &&
                      photo(
                        "scout",
                        "aspect-[16/10] w-full rounded-xl",
                        "480px",
                        t.probs[s.pr],
                      )}
                    <p>{msgText(m)}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      {s &&
                        (issue(s.f)?.id === s.id &&
                        !planned(s.f, PROBS[s.pr][1]) ? (
                          <button
                            type="button"
                            onClick={() => openPlan(s)}
                            className={primary}
                          >
                            {t.createTask}
                          </button>
                        ) : planned(s.f, PROBS[s.pr][1]) ? (
                          <span className="text-xs text-[#86efac]">
                            ✓ {t.inPlan}
                          </span>
                        ) : st.ops.some(
                            (o) =>
                              o.f === s.f &&
                              o.p === PROBS[s.pr][1] &&
                              o.d >= s.d,
                          ) ? (
                          <span className="text-xs text-[#86efac]">
                            ✓ {t.treated}
                          </span>
                        ) : null)}
                      {m.k === 2 && m.p !== undefined && low(m.p) && (
                        <button
                          type="button"
                          onClick={() => {
                            const p = m.p ?? 0;
                            go(4);
                            setRf({ p, q: "" });
                          }}
                          className={primary}
                        >
                          {t.order}
                        </button>
                      )}
                      {m.ok ? (
                        <span className={`text-xs ${muted}`}>✓ {t.acked}</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            put({
                              msgs: st.msgs.map((x) =>
                                x.id === m.id ? { ...x, ok: true } : x,
                              ),
                            })
                          }
                          className={ghost}
                        >
                          {t.ack}
                        </button>
                      )}
                      <span className={`ml-auto text-[11px] ${muted}`}>
                        {m.tm}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        )}
      </main>

      <footer
        className={`flex flex-wrap items-center gap-4 border-t border-white/[0.07] px-4 py-5 text-sm sm:px-6 ${muted}`}
      >
        <p className="mr-auto max-w-md">{t.demo}</p>
        <button
          type="button"
          onClick={() => {
            localStorage.removeItem(key);
            setSt(S0);
            setTab(0);
            setFsel(2);
            setFf(0);
            setSf(SF0);
            setSaved(null);
            setPlan(null);
            setOpenT(null);
            setNote("");
            setErr("");
            setRf({ p: 0, q: "" });
            setShift({});
          }}
          className="h-11 rounded-full border border-white/15 px-4 hover:border-white/40"
        >
          {t.reset}
        </button>
      </footer>

      {plan && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center"
          onClick={() => setPlan(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            tabIndex={-1}
            aria-label={t.pdTitle}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.key === "Escape" && setPlan(null)}
            className="grid max-h-[90svh] w-full max-w-xl gap-4 overflow-y-auto rounded-t-2xl border border-white/10 bg-[#121814] p-5 sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">{t.pdTitle}</h2>
                <p className={`text-xs ${muted}`}>
                  {t.field(plan.f)} · {t.ops[plan.op]} ·{" "}
                  {t.prod[plan.p].toLowerCase()} {dose(plan.p, plan.dose)} ·{" "}
                  {qty(plan.p, need(plan))}
                </p>
              </div>
              <button
                type="button"
                autoFocus
                onClick={() => setPlan(null)}
                className={`h-11 shrink-0 px-2 text-sm ${muted}`}
              >
                {t.close}
              </button>
            </div>
            <fieldset>
              <legend className="mb-1.5 text-sm font-semibold">
                {t.pdMachine}
              </legend>
              <div className="flex flex-wrap gap-1.5">
                {eligible(plan.op).map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={plan.m === m}
                    onClick={() =>
                      setPlan({ ...plan, m, d: firstDay(m, plan.f, plan.op) })
                    }
                    className="h-10 rounded-full border border-white/15 px-3 text-xs aria-pressed:border-[#facc15] aria-pressed:bg-[#facc15] aria-pressed:font-semibold aria-pressed:text-[#2a2200]"
                  >
                    {t.mshort[m]} · {MACH[m][2]} {t.perDay}
                    {st.mst[m] === 2 ? ` · ${t.mst[2]}` : ""}
                  </button>
                ))}
              </div>
              <p className={`mt-1.5 text-xs ${muted}`}>{t.pdLen(t.dn(plL))}</p>
            </fieldset>
            <fieldset>
              <legend className="mb-1.5 text-sm font-semibold">
                {t.pdDay}
              </legend>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {WX.map((_, d) => {
                  const why =
                    d < TODAY ? t.noFit : block(plan.m, d, plL, plan.op);
                  return (
                    <button
                      key={d}
                      type="button"
                      disabled={!!why}
                      aria-pressed={plan.d === d}
                      onClick={() => setPlan({ ...plan, d })}
                      className="grid min-h-14 content-center rounded-lg border border-white/15 px-2 py-1 text-left text-xs disabled:opacity-50 aria-pressed:border-[#facc15] aria-pressed:bg-[#facc15]/15"
                    >
                      <b className="font-semibold">
                        {range(d, Math.min(plL, DAYS - d))}
                      </b>
                      <span
                        className={why ? "text-[#fca5a5]" : "text-[#86efac]"}
                      >
                        {why ||
                          (plan.op === 0
                            ? `${WX[d][0]} ${t.ms}`
                            : t.anyWeather)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <div aria-live="polite" className="grid gap-2 text-sm">
              {plan.d < 0 && <p className="text-[#fca5a5]">{t.noDay}</p>}
              {avail(plan.p) < need(plan) && (
                <p className="text-[#fcd34d]">
                  {t.short(qty(plan.p, avail(plan.p)))}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={plan.d < 0 || !!block(plan.m, plan.d, plL, plan.op)}
              onClick={createTask}
              className={`${primary} justify-self-start`}
            >
              {t.pdCreate}
              {plan.d >= 0 ? ` · ${range(plan.d, plL)}` : ""}
            </button>
          </section>
        </div>
      )}

      {curT && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/60"
          onClick={() => setOpenT(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            tabIndex={-1}
            aria-label={taskLabel(curT)}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.key === "Escape" && setOpenT(null)}
            className="flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-white/10 bg-[#121814]"
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
              <div>
                <h2 className="font-semibold">{t.ops[curT.op]}</h2>
                <p className={`text-xs ${muted}`}>
                  {curT.f >= 0
                    ? `${t.field(curT.f)} · ${t.crops[FIELDS[curT.f][0]]} · ${area(curT.f)} ${t.ha}`
                    : t.mach[curT.m]}
                </p>
              </div>
              <button
                type="button"
                autoFocus
                onClick={() => setOpenT(null)}
                className={`h-11 shrink-0 px-2 text-sm ${muted}`}
              >
                {t.close}
              </button>
            </div>
            <div className="grid gap-4 p-5 text-sm">
              {curT.f >= 0 &&
                photo(
                  CROP_PHOTO[FIELDS[curT.f][0]],
                  "aspect-[16/10] w-full rounded-xl",
                  "448px",
                  t.crops[FIELDS[curT.f][0]],
                )}
              <dl className="grid gap-1.5">
                {(
                  [
                    [
                      t.tdRows[0],
                      `${t.mshort[curT.m]} · ${t.operators[curT.m]}`,
                    ],
                    [t.tdRows[1], range(curT.d, curT.len)],
                    ...(curT.p >= 0
                      ? [
                          [
                            t.tdRows[2],
                            `${t.prod[curT.p].toLowerCase()} ${qty(curT.p, need(curT))} · ${t.avail(qty(curT.p, st.stock[curT.p]))}`,
                          ],
                        ]
                      : []),
                    ...(curT.f >= 0
                      ? [
                          [
                            t.tdRows[3],
                            t.mProg(n(curT.ha, 0), n(area(curT.f), 0)),
                          ],
                        ]
                      : []),
                  ] as [string, string][]
                ).map(([k, v]) => (
                  <div
                    key={k}
                    className="flex justify-between gap-3 rounded-lg bg-white/[0.04] px-3 py-2"
                  >
                    <dt className={muted}>{k}</dt>
                    <dd className="text-right font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
              {curT.op === 0 && <p className={muted}>{t.planNote}</p>}
              {err && (
                <p role="alert" className="text-[#fca5a5]">
                  {err}
                </p>
              )}
              {curT.done ? (
                <p className="rounded-xl bg-[#4ade80]/10 p-3 text-[#bbf7d0]">
                  ✓ {t.doneNote}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => doneTask(curT.id)}
                    className={primary}
                  >
                    {t.markDone}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      put({ tasks: st.tasks.filter((x) => x.id !== curT.id) });
                      setOpenT(null);
                    }}
                    className={ghost}
                  >
                    {t.cancelTask}
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
