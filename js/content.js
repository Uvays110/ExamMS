// Course content: English speaking from zero (A0 → A1), British English.
// 10 units × 3 days = a 30-day path. Everything here is plain data, so new
// units, phrases or dialogues can be added without touching the app code.
//
// Placeholders in dialogue lines ({name}, {country}, {city}, {number},
// {month}, {any}) accept the student's own words.

export const PLACEHOLDER_RU = {
  name: "ваше имя",
  country: "ваша страна",
  city: "ваш город",
  number: "число",
  month: "месяц",
  any: "ваш вариант",
};

// Pronunciation sets — sounds that are hard for Russian / Uzbek speakers.
export const SOUNDS = {
  h: {
    id: "h",
    title: "H — лёгкий выдох",
    ipa: "/h/",
    tip: "Это не русское «х». Просто тёплый выдох, как будто греете руки дыханием.",
    words: ["hello", "hi", "how", "house", "happy", "have"],
    pairs: [
      ["hat", "at"],
      ["heat", "eat"],
      ["hold", "old"],
    ],
    sentence: "Hello! How are you?",
  },
  wv: {
    id: "wv",
    title: "W и V — разные звуки",
    ipa: "/w/ · /v/",
    tip: "W — губы трубочкой, как в начале «у». V — верхние зубы касаются нижней губы, как русское «в».",
    words: ["we", "where", "what", "west", "very", "live"],
    pairs: [
      ["west", "vest"],
      ["wine", "vine"],
      ["wet", "vet"],
    ],
    sentence: "We have a very big window.",
  },
  stress: {
    id: "stress",
    title: "Thirteen или thirty — ударение",
    ipa: "thirˈteen · ˈthirty",
    tip: "В числах на -teen ударение в конце: thir-TEEN. В числах на -ty — в начале: THIR-ty.",
    words: ["thirteen", "thirty", "fifteen", "fifty", "eighteen", "eighty"],
    pairs: [
      ["thirteen", "thirty"],
      ["fifteen", "fifty"],
      ["eighteen", "eighty"],
    ],
    sentence: "I'm thirteen, not thirty!",
  },
  iee: {
    id: "iee",
    title: "Короткий [ɪ] и долгий [iː]",
    ipa: "/ɪ/ · /iː/",
    tip: "Долгий [iː] — улыбнитесь и тяните: sheep. Короткий [ɪ] — коротко и расслабленно, почти «ы»: ship.",
    words: ["it", "big", "sit", "sheep", "three", "green"],
    pairs: [
      ["ship", "sheep"],
      ["sit", "seat"],
      ["live", "leave"],
    ],
    sentence: "Please sit in the green seat.",
  },
  dh: {
    id: "dh",
    title: "TH звонкий — this, mother",
    ipa: "/ð/",
    tip: "Кончик языка между зубами и звонкий звук, как «з», но язык между зубами. Не «з» и не «д»!",
    words: ["this", "that", "the", "mother", "father", "brother"],
    pairs: [
      ["they", "day"],
      ["then", "den"],
      ["those", "doze"],
    ],
    sentence: "This is my mother and that is my father.",
  },
  th: {
    id: "th",
    title: "TH глухой — think, three",
    ipa: "/θ/",
    tip: "Кончик языка между зубами, звук глухой — как будто тихо дуете. Не «с» и не «ф»!",
    words: ["think", "three", "thanks", "Thursday", "month", "birthday"],
    pairs: [
      ["think", "sink"],
      ["three", "tree"],
      ["thank", "tank"],
    ],
    sentence: "I think it's Thursday.",
  },
  ae: {
    id: "ae",
    title: "[æ] и [e] — man и men",
    ipa: "/æ/ · /e/",
    tip: "[æ] — рот широко открыт, звук между «а» и «э»: man. [e] — как русское «э»: men.",
    words: ["man", "cat", "bag", "apple", "black", "bed"],
    pairs: [
      ["man", "men"],
      ["bad", "bed"],
      ["sad", "said"],
    ],
    sentence: "The black cat is on the bed.",
  },
  finals: {
    id: "finals",
    title: "Звонкий конец слова",
    ipa: "bag · dog · bed",
    tip: "В английском конец слова не оглушают: bag ≠ back, bed ≠ bet. Окончание -s: books [s], bags [z].",
    words: ["bag", "dog", "bed", "books", "bags", "shoes"],
    pairs: [
      ["bag", "back"],
      ["dog", "dock"],
      ["bed", "bet"],
    ],
    sentence: "I have two bags and three books.",
  },
  ng: {
    id: "ng",
    title: "NG — sing, morning",
    ipa: "/ŋ/",
    tip: "Звук [ŋ] идёт через нос, задняя часть языка касается нёба. В конце нет «г»: sing, а не «синг».",
    words: ["sing", "song", "morning", "thing", "long", "English"],
    pairs: [
      ["sin", "sing"],
      ["thin", "thing"],
      ["ran", "rang"],
    ],
    sentence: "I sing English songs in the morning.",
  },
  weak: {
    id: "weak",
    title: "Короткие слова: a, of, to, and",
    ipa: "/ə/",
    tip: "Маленькие слова произносятся быстро и слабо, сливаясь с соседними: a cup of tea → «экап-эв-ти».",
    words: ["a cup of tea", "fish and chips", "I want to go", "a lot of people", "at the bank", "for you"],
    pairs: [],
    sentence: "Can I have a cup of tea, please?",
  },
};

const Q = (id, type, q, ru, frames, model, extra = {}) => ({ id, type, q, ru, frames, model, ...extra });
const P = (en, ru) => ({ en, ru });
const app = (en, ru) => ({ who: "app", en, ru });
const you = (en, ru, alts = []) => ({ who: "you", en, ru, alts });

export const UNITS = [
  // ── Unit 1 ────────────────────────────────────────────────────────────
  {
    id: "u1",
    title: "Hello!",
    ru: "Привет! Знакомство",
    goal: "Поздороваться, назвать своё имя и спросить, как дела.",
    sound: "h",
    words: [
      ["hello", "привет, здравствуйте"],
      ["hi", "привет"],
      ["good morning", "доброе утро"],
      ["good evening", "добрый вечер"],
      ["name", "имя"],
      ["my", "мой"],
      ["your", "твой, ваш"],
      ["nice to meet you", "приятно познакомиться"],
      ["thank you", "спасибо"],
      ["please", "пожалуйста"],
      ["yes", "да"],
      ["no", "нет"],
      ["goodbye", "до свидания"],
    ],
    phrases: [
      P("Hello!", "Здравствуйте!"),
      P("Good morning!", "Доброе утро!"),
      P("My name is Anna.", "Меня зовут Анна."),
      P("I'm Tom.", "Я Том."),
      P("What's your name?", "Как тебя зовут?"),
      P("Nice to meet you.", "Приятно познакомиться."),
      P("Nice to meet you too.", "Мне тоже приятно."),
      P("How are you?", "Как дела?"),
      P("I'm fine, thank you.", "Хорошо, спасибо."),
      P("Goodbye! See you later.", "До свидания! Увидимся."),
    ],
    questions: [
      Q("u1q1", "name", "What's your name?", "Как тебя зовут?", ["My name is ___.", "I'm ___."], "My name is Anna.", { profile: "name" }),
      Q("u1q2", "howareyou", "How are you?", "Как дела?", ["I'm fine, thank you.", "I'm good, thanks."], "I'm fine, thank you."),
      Q("u1q3", "greeting", "Good morning!", "Вам сказали «Доброе утро!». Поздоровайтесь в ответ.", ["Good morning!", "Hello!"], "Good morning!"),
      Q("u1q4", "nicetomeet", "Nice to meet you!", "Вам сказали «Приятно познакомиться». Ответьте.", ["Nice to meet you too."], "Nice to meet you too."),
    ],
    dialogues: [
      {
        id: "d1",
        title: "Meeting a new friend",
        ru: "Знакомство с новым другом",
        lines: [
          app("Hello! I'm Tom.", "Привет! Я Том."),
          you("Hi, Tom! My name is {name}.", "Привет, Том! Меня зовут …", ["Hi! I'm {name}.", "Hello! I'm {name}."]),
          app("Nice to meet you.", "Приятно познакомиться."),
          you("Nice to meet you too.", "Мне тоже приятно."),
          app("How are you?", "Как дела?"),
          you("I'm fine, thank you. And you?", "Хорошо, спасибо. А у тебя?", ["I'm good, thanks. And you?", "Fine, thanks. And you?"]),
          app("I'm great, thanks. Goodbye!", "Отлично, спасибо. Пока!"),
          you("Goodbye!", "Пока!", ["Bye!", "See you!", "Bye bye!"]),
        ],
      },
    ],
    talk: null,
  },

  // ── Unit 2 ────────────────────────────────────────────────────────────
  {
    id: "u2",
    title: "Where are you from?",
    ru: "Откуда вы?",
    goal: "Сказать, из какой вы страны и в каком городе живёте.",
    sound: "wv",
    words: [
      ["country", "страна"],
      ["city", "город"],
      ["from", "из"],
      ["live", "жить"],
      ["where", "где, откуда"],
      ["big", "большой"],
      ["small", "маленький"],
      ["beautiful", "красивый"],
      ["Uzbekistan", "Узбекистан"],
      ["Russia", "Россия"],
      ["England", "Англия"],
      ["London", "Лондон"],
    ],
    phrases: [
      P("I'm from Uzbekistan.", "Я из Узбекистана."),
      P("I live in Tashkent.", "Я живу в Ташкенте."),
      P("Where are you from?", "Откуда ты?"),
      P("Where do you live?", "Где ты живёшь?"),
      P("I'm from London.", "Я из Лондона."),
      P("It's a big city.", "Это большой город."),
      P("It's a beautiful city.", "Это красивый город."),
      P("My city is small.", "Мой город маленький."),
      P("Tashkent is in Uzbekistan.", "Ташкент находится в Узбекистане."),
      P("I love my city.", "Я люблю свой город."),
    ],
    questions: [
      Q("u2q1", "from", "Where are you from?", "Откуда ты?", ["I'm from ___."], "I'm from Uzbekistan.", { profile: "country" }),
      Q("u2q2", "live", "Where do you live?", "Где ты живёшь?", ["I live in ___."], "I live in Tashkent.", { profile: "city" }),
      Q("u2q3", "bigsmall", "Is your city big or small?", "Твой город большой или маленький?", ["It's a big city.", "It's a small city."], "It's a big city."),
      Q("u2q4", "yesno", "Do you like your city?", "Тебе нравится твой город?", ["Yes, I do. I love my city.", "No, I don't."], "Yes, I do. I love my city."),
    ],
    dialogues: [
      {
        id: "d1",
        title: "At an English class",
        ru: "На уроке английского",
        lines: [
          app("Hi! I'm Emma. I'm from London.", "Привет! Я Эмма. Я из Лондона."),
          you("Hi, Emma! I'm {name}. I'm from {country}.", "Привет, Эмма! Я … Я из …", ["Hello! My name is {name}. I'm from {country}."]),
          app("Where do you live?", "Где ты живёшь?"),
          you("I live in {city}.", "Я живу в …"),
          app("Is it a big city?", "Это большой город?"),
          you("Yes, it is. It's a big city.", "Да. Это большой город.", ["No, it isn't. It's a small city.", "It's a big city.", "It's a small city."]),
          app("Cool! I love big cities.", "Здорово! Я люблю большие города."),
          you("Me too!", "Я тоже!", ["I love my city too."]),
        ],
      },
    ],
    talk: {
      stage: 3,
      title: "Introduce yourself",
      sample: "My name is Aziz. I'm from Uzbekistan. I live in Tashkent.",
      ru: "Представьтесь в трёх предложениях: имя, страна, город.",
      frame: "My name is ___. I'm from ___. I live in ___.",
      minSentences: 3,
      checklist: [
        { label: "Имя — My name is…", re: "my name is [a-z]+" },
        { label: "Страна — I'm from…", re: "from [a-z]+" },
        { label: "Город — I live in…", re: "live in [a-z]+" },
      ],
    },
  },

  // ── Unit 3 ────────────────────────────────────────────────────────────
  {
    id: "u3",
    title: "Numbers and age",
    ru: "Числа и возраст",
    goal: "Считать, назвать свой возраст и месяц дня рождения.",
    sound: "stress",
    words: [
      ["one, two, three", "один, два, три"],
      ["ten", "десять"],
      ["twenty", "двадцать"],
      ["age", "возраст"],
      ["old", "лет (возраст), старый"],
      ["year", "год"],
      ["birthday", "день рождения"],
      ["month", "месяц"],
      ["May", "май"],
      ["favourite", "любимый"],
      ["number", "число, номер"],
    ],
    phrases: [
      P("One, two, three, four, five.", "Один, два, три, четыре, пять."),
      P("How old are you?", "Сколько тебе лет?"),
      P("I'm twenty years old.", "Мне двадцать лет."),
      P("She's eight.", "Ей восемь."),
      P("When is your birthday?", "Когда у тебя день рождения?"),
      P("My birthday is in May.", "Мой день рождения в мае."),
      P("Thirteen, thirty.", "Тринадцать, тридцать."),
      P("I have three books.", "У меня три книги."),
      P("My favourite number is seven.", "Моё любимое число — семь."),
      P("Happy birthday!", "С днём рождения!"),
    ],
    questions: [
      Q("u3q1", "age", "How old are you?", "Сколько тебе лет?", ["I'm ___ years old.", "I'm ___."], "I'm twenty years old.", { profile: "age" }),
      Q("u3q2", "month", "When is your birthday?", "Когда у тебя день рождения? (месяц)", ["My birthday is in ___."], "My birthday is in May.", { profile: "birthday" }),
      Q("u3q3", "number", "What's your favourite number?", "Какое твоё любимое число?", ["My favourite number is ___."], "My favourite number is seven."),
      Q("u3q4", "count", "Can you count to five?", "Сосчитайте вслух до пяти.", ["One, two, three, four, five."], "One, two, three, four, five."),
    ],
    dialogues: [
      {
        id: "d1",
        title: "Birthdays",
        ru: "Дни рождения",
        lines: [
          app("How old are you?", "Сколько тебе лет?"),
          you("I'm {number} years old. And you?", "Мне … лет. А тебе?", ["I'm {number}. And you?"]),
          app("I'm twenty-five. When is your birthday?", "Мне двадцать пять. Когда у тебя день рождения?"),
          you("My birthday is in {month}.", "Мой день рождения в …", ["It's in {month}."]),
          app("Nice! My birthday is in June.", "Здорово! Мой день рождения в июне."),
          you("Happy birthday in June!", "Заранее с днём рождения!", ["Cool!", "Nice!"]),
        ],
      },
    ],
    talk: {
      stage: 3,
      title: "Me in numbers",
      sample: "I'm twenty years old. My birthday is in May. My favourite number is seven.",
      ru: "Три предложения о себе: возраст, день рождения, любимое число.",
      frame: "I'm ___ years old. My birthday is in ___. My favourite number is ___.",
      minSentences: 3,
      checklist: [
        { label: "Возраст — I'm … years old", re: "years old|i am (?:[a-z]+ )?(?:ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy)" },
        { label: "День рождения — My birthday is in…", re: "birthday" },
        { label: "Любимое число — My favourite number is…", re: "favourite number|number is" },
      ],
    },
  },

  // ── Unit 4 ────────────────────────────────────────────────────────────
  {
    id: "u4",
    title: "What do you do?",
    ru: "Работа и учёба",
    goal: "Рассказать, кем вы работаете или где учитесь, и зачем учите английский.",
    sound: "iee",
    words: [
      ["student", "студент, ученик"],
      ["teacher", "учитель"],
      ["doctor", "врач"],
      ["driver", "водитель"],
      ["engineer", "инженер"],
      ["job", "работа"],
      ["work", "работать"],
      ["study", "учиться, изучать"],
      ["school", "школа"],
      ["university", "университет"],
      ["office", "офис"],
      ["English", "английский язык"],
    ],
    phrases: [
      P("I'm a student.", "Я студент."),
      P("I'm a teacher.", "Я учитель."),
      P("What do you do?", "Чем ты занимаешься?"),
      P("I work in an office.", "Я работаю в офисе."),
      P("I study at school.", "Я учусь в школе."),
      P("I study English.", "Я изучаю английский."),
      P("She's a doctor.", "Она врач."),
      P("He works in a hospital.", "Он работает в больнице."),
      P("I like my job.", "Мне нравится моя работа."),
      P("English is important for me.", "Английский важен для меня."),
    ],
    questions: [
      Q("u4q1", "job", "What do you do?", "Кем ты работаешь или учишься?", ["I'm a ___.", "I'm a student.", "I work in ___."], "I'm a student.", { profile: "job" }),
      Q("u4q2", "study", "What do you study?", "Что ты изучаешь?", ["I study ___."], "I study English."),
      Q("u4q3", "workplace", "Where do you work or study?", "Где ты работаешь или учишься?", ["I study at ___.", "I work in ___."], "I study at school."),
      Q("u4q4", "open", "Why do you study English?", "Зачем ты учишь английский?", ["I study English for my job.", "I want to travel."], "I study English for my job."),
      Q("u4q5", "yesno", "Do you like your job or school?", "Тебе нравится твоя работа или учёба?", ["Yes, I do.", "No, I don't."], "Yes, I do. I like it."),
    ],
    dialogues: [
      {
        id: "d1",
        title: "A new student",
        ru: "Новый ученик",
        lines: [
          app("Hi! Are you a new student?", "Привет! Ты новый ученик?"),
          you("Yes, I am. I'm {name}.", "Да. Я …", ["Yes, I am.", "No, I'm not. I'm a teacher."]),
          app("Welcome! What do you study?", "Добро пожаловать! Что ты изучаешь?"),
          you("I study English.", "Я изучаю английский."),
          app("Great! Why do you study English?", "Отлично! Зачем ты учишь английский?"),
          you("For my job.", "Для работы.", ["I want to travel.", "For my work.", "For my studies."]),
          app("Good luck!", "Удачи!"),
          you("Thank you!", "Спасибо!", ["Thanks!", "Thank you very much!"]),
        ],
      },
    ],
    talk: {
      stage: 4,
      title: "About me",
      sample: "My name is Aziz. I live in Tashkent. I'm twenty years old. I'm a student. I study English because I want to travel.",
      ru: "Мини-рассказ о себе: 4–6 предложений. Имя, город, возраст, работа или учёба, зачем английский.",
      frame: "My name is ___. I live in ___. I'm ___ years old. I'm a ___. I study English because ___.",
      minSentences: 5,
      checklist: [
        { label: "Имя", re: "my name is [a-z]+" },
        { label: "Город или страна", re: "live in [a-z]+|from [a-z]+" },
        { label: "Возраст", re: "years old|i am (?:ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty)" },
        { label: "Работа или учёба", re: "i am an? [a-z]+|i work|i study" },
        { label: "Зачем английский", re: "english" },
      ],
    },
  },

  // ── Unit 5 ────────────────────────────────────────────────────────────
  {
    id: "u5",
    title: "My family",
    ru: "Моя семья",
    goal: "Рассказать, кто есть в вашей семье и кем работают родители.",
    sound: "dh",
    words: [
      ["family", "семья"],
      ["mother / mum", "мама"],
      ["father / dad", "папа"],
      ["parents", "родители"],
      ["brother", "брат"],
      ["sister", "сестра"],
      ["son", "сын"],
      ["daughter", "дочь"],
      ["husband", "муж"],
      ["wife", "жена"],
      ["grandmother", "бабушка"],
      ["children", "дети"],
    ],
    phrases: [
      P("This is my family.", "Это моя семья."),
      P("This is my mother.", "Это моя мама."),
      P("I have a brother.", "У меня есть брат."),
      P("I have two sisters.", "У меня две сестры."),
      P("My father is a driver.", "Мой папа — водитель."),
      P("My mother is very kind.", "Моя мама очень добрая."),
      P("Do you have any brothers or sisters?", "У тебя есть братья или сёстры?"),
      P("I don't have any sisters.", "У меня нет сестёр."),
      P("We live together.", "Мы живём вместе."),
      P("I love my family.", "Я люблю свою семью."),
    ],
    questions: [
      Q("u5q1", "familysize", "How many people are in your family?", "Сколько человек в твоей семье?", ["There are ___ people in my family."], "There are five people in my family.", { profile: "family" }),
      Q("u5q2", "siblings", "Do you have any brothers or sisters?", "У тебя есть братья или сёстры?", ["I have a brother.", "I have two sisters.", "I don't have any brothers or sisters."], "I have a brother and a sister.", { profile: "siblings" }),
      Q("u5q3", "parentjob", "What does your mother do?", "Кем работает твоя мама?", ["She's a ___.", "My mother is a ___."], "She's a teacher."),
      Q("u5q4", "bigsmall", "Is your family big or small?", "Твоя семья большая или маленькая?", ["My family is big.", "My family is small."], "My family is big."),
    ],
    dialogues: [
      {
        id: "d1",
        title: "A family photo",
        ru: "Семейное фото",
        lines: [
          app("Who is this?", "Кто это?"),
          you("This is my mother.", "Это моя мама.", ["This is my mum.", "It's my mother."]),
          app("She's beautiful! And who is this?", "Она красивая! А это кто?"),
          you("This is my brother. His name is {any}.", "Это мой брат. Его зовут …", ["This is my brother."]),
          app("How old is he?", "Сколько ему лет?"),
          you("He's {number}.", "Ему …", ["He's {number} years old."]),
          app("Do you have any sisters?", "У тебя есть сёстры?"),
          you("Yes, I do.", "Да, есть.", ["No, I don't.", "Yes, I have a sister.", "No, I don't have any sisters."]),
        ],
      },
    ],
    talk: {
      stage: 4,
      title: "My family",
      sample: "There are five people in my family. I have a brother and a sister. My mother is a teacher. My father is a driver. I love my family.",
      ru: "Расскажите о семье: сколько вас, кто есть, кем работают родители, как вы к ним относитесь.",
      frame: "There are ___ people in my family. I have ___. My mother is a ___. My father is a ___. I love my family.",
      minSentences: 5,
      checklist: [
        { label: "Сколько человек", re: "people in my family|there are [a-z]+ of us|we are [a-z]+" },
        { label: "Братья или сёстры", re: "brother|sister" },
        { label: "Мама", re: "mother|mum" },
        { label: "Папа", re: "father|dad" },
        { label: "Чувства — I love…", re: "i love|i like" },
      ],
    },
  },

  // ── Unit 6 ────────────────────────────────────────────────────────────
  {
    id: "u6",
    title: "My day",
    ru: "Мой день",
    goal: "Рассказать о своём обычном дне и назвать время.",
    sound: "th",
    words: [
      ["get up", "вставать"],
      ["have breakfast", "завтракать"],
      ["go to work", "идти на работу"],
      ["have lunch", "обедать"],
      ["come home", "приходить домой"],
      ["have dinner", "ужинать"],
      ["go to bed", "ложиться спать"],
      ["morning", "утро"],
      ["evening", "вечер"],
      ["every day", "каждый день"],
      ["o'clock", "(ровно) … часов"],
    ],
    phrases: [
      P("I get up at seven.", "Я встаю в семь."),
      P("I have breakfast at eight.", "Я завтракаю в восемь."),
      P("I go to school every day.", "Я хожу в школу каждый день."),
      P("I have lunch at one o'clock.", "Я обедаю в час."),
      P("What time is it?", "Который час?"),
      P("It's nine o'clock.", "Сейчас девять часов."),
      P("I come home in the evening.", "Я прихожу домой вечером."),
      P("I watch TV in the evening.", "Вечером я смотрю телевизор."),
      P("I go to bed at eleven.", "Я ложусь спать в одиннадцать."),
      P("My day is very busy.", "Мой день очень загружен."),
    ],
    questions: [
      Q("u6q1", "time", "What time do you get up?", "Во сколько ты встаёшь?", ["I get up at ___."], "I get up at seven.", { profile: "getup" }),
      Q("u6q2", "meal", "What do you have for breakfast?", "Что ты ешь на завтрак?", ["I have ___ for breakfast."], "I have eggs and tea for breakfast."),
      Q("u6q3", "time", "What time do you go to bed?", "Во сколько ты ложишься спать?", ["I go to bed at ___."], "I go to bed at eleven."),
      Q("u6q4", "open", "What do you do in the evening?", "Что ты делаешь вечером?", ["I watch TV.", "I read books.", "I go for a walk."], "I watch TV and read books."),
    ],
    dialogues: [
      {
        id: "d1",
        title: "A busy morning",
        ru: "Утро",
        lines: [
          app("Good morning! What time do you get up?", "Доброе утро! Во сколько ты встаёшь?"),
          you("I get up at {number}.", "Я встаю в …", ["At {number}."]),
          app("Wow! Do you have breakfast?", "Ого! А ты завтракаешь?"),
          you("Yes, I do. I have tea and bread.", "Да. Я пью чай с хлебом.", ["No, I don't.", "Yes, I do."]),
          app("What time do you go to work?", "Во сколько ты идёшь на работу?"),
          you("I go to work at {number}.", "Я иду на работу в …", ["I go to school at {number}.", "At {number}."]),
          app("Have a nice day!", "Хорошего дня!"),
          you("Thanks, you too!", "Спасибо, и тебе!", ["Thank you!", "You too!"]),
        ],
      },
    ],
    talk: {
      stage: 4,
      title: "My day",
      sample: "I get up at seven. I have eggs and tea for breakfast. I go to work at eight. In the evening I watch TV. I go to bed at eleven.",
      ru: "Расскажите о своём обычном дне: утро, работа или учёба, обед, вечер, сон.",
      frame: "I get up at ___. I have ___ for breakfast. I go to ___ at ___. In the evening I ___. I go to bed at ___.",
      minSentences: 5,
      checklist: [
        { label: "Подъём — I get up at…", re: "get up|wake up" },
        { label: "Завтрак", re: "breakfast" },
        { label: "Работа или учёба", re: "go to (?:work|school|university|college)|i work|i study" },
        { label: "Вечер", re: "evening|dinner|watch|read" },
        { label: "Сон — I go to bed at…", re: "go to bed|sleep" },
      ],
    },
  },

  // ── Unit 7 ────────────────────────────────────────────────────────────
  {
    id: "u7",
    title: "Food and café",
    ru: "Еда и кафе",
    goal: "Сказать, что вы любите есть, и заказать в кафе.",
    sound: "ae",
    words: [
      ["coffee", "кофе"],
      ["tea", "чай"],
      ["water", "вода"],
      ["juice", "сок"],
      ["bread", "хлеб"],
      ["cheese", "сыр"],
      ["chicken", "курица"],
      ["rice", "рис"],
      ["cake", "торт, пирожное"],
      ["sandwich", "сэндвич"],
      ["menu", "меню"],
      ["the bill", "счёт"],
    ],
    phrases: [
      P("I like pizza.", "Я люблю пиццу."),
      P("I don't like coffee.", "Я не люблю кофе."),
      P("A tea, please.", "Чай, пожалуйста."),
      P("Can I have a coffee, please?", "Можно мне кофе?"),
      P("Anything else?", "Что-нибудь ещё?"),
      P("No, thank you.", "Нет, спасибо."),
      P("How much is it?", "Сколько это стоит?"),
      P("It's five pounds.", "Это стоит пять фунтов."),
      P("Can I have the bill, please?", "Можно счёт, пожалуйста?"),
      P("This cake is delicious!", "Этот торт очень вкусный!"),
    ],
    questions: [
      Q("u7q1", "like", "What food do you like?", "Какую еду ты любишь?", ["I like ___."], "I like pizza and rice.", { profile: "food" }),
      Q("u7q2", "dislike", "What food don't you like?", "Какую еду ты не любишь?", ["I don't like ___."], "I don't like fish."),
      Q("u7q3", "choice", "Tea or coffee?", "Чай или кофе?", ["Tea, please.", "Coffee, please."], "Tea, please."),
      Q("u7q4", "order", "What would you like?", "Что вы будете заказывать?", ["Can I have a ___, please?", "A ___, please."], "Can I have a sandwich, please?"),
    ],
    dialogues: [
      {
        id: "d1",
        title: "In a café",
        ru: "В кафе",
        lines: [
          app("Hello! What would you like?", "Здравствуйте! Что будете заказывать?"),
          you("Can I have a coffee, please?", "Можно мне кофе?", ["A coffee, please.", "Can I have a tea, please?", "A tea, please."]),
          app("Sure. Anything else?", "Конечно. Что-нибудь ещё?"),
          you("Yes, a cake, please.", "Да, пирожное, пожалуйста.", ["No, thank you.", "A sandwich, please."]),
          app("Here you are.", "Пожалуйста, вот."),
          you("Thank you! How much is it?", "Спасибо! Сколько с меня?", ["How much is it?"]),
          app("It's six pounds.", "Шесть фунтов."),
          you("Here you are.", "Вот, пожалуйста.", ["Thank you.", "Here you are. Thank you."]),
        ],
      },
    ],
    talk: {
      stage: 3,
      title: "My favourite food",
      sample: "I like pizza and rice. I don't like fish. My favourite drink is tea.",
      ru: "Три предложения о еде: что любите, что не любите, любимый напиток.",
      frame: "I like ___. I don't like ___. My favourite drink is ___.",
      minSentences: 3,
      checklist: [
        { label: "Что любите — I like…", re: "i (?:really )?(?:like|love) " },
        { label: "Что не любите — I don't like…", re: "do not like|hate" },
        { label: "Напиток", re: "tea|coffee|water|juice|milk|drink" },
      ],
    },
  },

  // ── Unit 8 ────────────────────────────────────────────────────────────
  {
    id: "u8",
    title: "Shopping",
    ru: "Покупки",
    goal: "Спросить цену, выбрать размер и цвет, купить вещь.",
    sound: "finals",
    words: [
      ["shop", "магазин"],
      ["buy", "покупать"],
      ["cheap", "дешёвый"],
      ["expensive", "дорогой"],
      ["size", "размер"],
      ["colour", "цвет"],
      ["red / blue / black", "красный / синий / чёрный"],
      ["shirt", "рубашка"],
      ["shoes", "обувь"],
      ["bag", "сумка"],
      ["card", "карта (банковская)"],
      ["cash", "наличные"],
    ],
    phrases: [
      P("How much is this shirt?", "Сколько стоит эта рубашка?"),
      P("It's twenty pounds.", "Двадцать фунтов."),
      P("That's cheap!", "Это дёшево!"),
      P("That's expensive.", "Это дорого."),
      P("Do you have it in blue?", "У вас есть такая же синяя?"),
      P("What size?", "Какой размер?"),
      P("Medium, please.", "Средний, пожалуйста."),
      P("Can I try it on?", "Можно примерить?"),
      P("I'll take it.", "Я возьму."),
      P("Can I pay by card?", "Можно оплатить картой?"),
    ],
    questions: [
      Q("u8q1", "colour", "What's your favourite colour?", "Какой твой любимый цвет?", ["My favourite colour is ___."], "My favourite colour is blue.", { profile: "colour" }),
      Q("u8q2", "want", "What do you want to buy?", "Что ты хочешь купить?", ["I want to buy ___."], "I want to buy new shoes."),
      Q("u8q3", "pay", "Cash or card?", "Наличными или картой?", ["By card, please.", "Cash, please."], "By card, please."),
      Q("u8q4", "yesno", "Do you like shopping?", "Ты любишь ходить по магазинам?", ["Yes, I do.", "No, I don't."], "Yes, I do. I love shopping."),
    ],
    dialogues: [
      {
        id: "d1",
        title: "In a clothes shop",
        ru: "В магазине одежды",
        lines: [
          app("Hello! Can I help you?", "Здравствуйте! Вам помочь?"),
          you("Yes, please. How much is this shirt?", "Да, пожалуйста. Сколько стоит эта рубашка?", ["How much is this shirt?"]),
          app("It's twenty pounds.", "Двадцать фунтов."),
          you("Do you have it in blue?", "А есть синяя?", ["Do you have it in black?", "Do you have it in white?"]),
          app("Yes, we do. What size?", "Да, есть. Какой размер?"),
          you("Medium, please.", "Средний, пожалуйста.", ["Small, please.", "Large, please."]),
          app("Here you are.", "Вот, пожалуйста."),
          you("Thank you. I'll take it.", "Спасибо. Я возьму.", ["I'll take it.", "Can I pay by card?"]),
        ],
      },
    ],
    talk: {
      stage: 3,
      title: "Shopping",
      sample: "I want to buy new shoes. My favourite colour is blue. I pay by card.",
      ru: "Три предложения: что хотите купить, любимый цвет, как платите.",
      frame: "I want to buy ___. My favourite colour is ___. I pay by card.",
      minSentences: 3,
      checklist: [
        { label: "Что купить — I want to buy…", re: "want to buy|need|would like" },
        { label: "Цвет", re: "red|blue|green|yellow|black|white|pink|purple|orange|brown|grey|colour" },
        { label: "Оплата — card / cash", re: "card|cash" },
      ],
    },
  },

  // ── Unit 9 ────────────────────────────────────────────────────────────
  {
    id: "u9",
    title: "In the city",
    ru: "В городе",
    goal: "Спросить дорогу и рассказать, что есть рядом с домом.",
    sound: "ng",
    words: [
      ["street", "улица"],
      ["bank", "банк"],
      ["park", "парк"],
      ["station", "станция, вокзал"],
      ["hospital", "больница"],
      ["left", "налево"],
      ["right", "направо"],
      ["straight on", "прямо"],
      ["near", "рядом, близко"],
      ["next to", "рядом с"],
      ["opposite", "напротив"],
      ["far", "далеко"],
    ],
    phrases: [
      P("Excuse me, where is the bank?", "Извините, где банк?"),
      P("Go straight on.", "Идите прямо."),
      P("Turn left.", "Поверните налево."),
      P("Turn right.", "Поверните направо."),
      P("It's next to the park.", "Это рядом с парком."),
      P("It's opposite the station.", "Это напротив вокзала."),
      P("Is it far?", "Это далеко?"),
      P("No, it's near.", "Нет, это близко."),
      P("There is a café on my street.", "На моей улице есть кафе."),
      P("Thank you for your help.", "Спасибо за помощь."),
    ],
    questions: [
      Q("u9q1", "nearhome", "What is near your home?", "Что есть рядом с твоим домом?", ["There is a ___ near my home."], "There is a park near my home."),
      Q("u9q2", "transport", "How do you go to work or school?", "Как ты добираешься на работу или учёбу?", ["I go by bus.", "I walk."], "I go by bus."),
      Q("u9q3", "place", "What is your favourite place in your city?", "Твоё любимое место в городе?", ["My favourite place is ___."], "My favourite place is the park."),
      Q("u9q4", "expect", "Ask the way to the bank.", "Спросите, как пройти к банку.", ["Excuse me, where is the bank?"], "Excuse me, where is the bank?"),
    ],
    dialogues: [
      {
        id: "d1",
        title: "Asking the way",
        ru: "Как пройти?",
        lines: [
          you("Excuse me, where is the bank?", "Извините, где банк?", ["Excuse me, where's the bank?"]),
          app("Go straight on and turn left.", "Идите прямо и поверните налево."),
          you("Is it far?", "Это далеко?"),
          app("No, it's near. It's next to the park.", "Нет, близко. Рядом с парком."),
          you("Thank you for your help!", "Спасибо за помощь!", ["Thank you very much!", "Thanks a lot!"]),
          app("You're welcome!", "Пожалуйста!"),
        ],
      },
    ],
    talk: {
      stage: 4,
      title: "My city",
      sample: "I live in Tashkent. It's a big city. There is a park near my home. My favourite place is the park. I go to work by bus.",
      ru: "Расскажите о своём городе: где вы живёте, какой город, что рядом с домом, любимое место, транспорт.",
      frame: "I live in ___. It's a ___ city. There is a ___ near my home. My favourite place is ___. I go to work by ___.",
      minSentences: 5,
      checklist: [
        { label: "Где живёте", re: "live in [a-z]+" },
        { label: "Какой город", re: "big|small|beautiful|nice|old|new|busy|quiet" },
        { label: "Что рядом — There is…", re: "there is|there are|near" },
        { label: "Любимое место", re: "favourite place|i like going|i love going|i like the|i love the" },
        { label: "Транспорт", re: "by (?:bus|car|metro|taxi|bike|train|underground)|walk|on foot" },
      ],
    },
  },

  // ── Unit 10 ───────────────────────────────────────────────────────────
  {
    id: "u10",
    title: "Free time",
    ru: "Свободное время",
    goal: "Рассказать о хобби, выходных и о том, что вы умеете.",
    sound: "weak",
    words: [
      ["free time", "свободное время"],
      ["hobby", "хобби"],
      ["football", "футбол"],
      ["music", "музыка"],
      ["film", "фильм"],
      ["swim", "плавать"],
      ["dance", "танцевать"],
      ["cook", "готовить"],
      ["read", "читать"],
      ["weekend", "выходные"],
      ["can / can't", "умею / не умею"],
      ["sometimes", "иногда"],
    ],
    phrases: [
      P("I like reading.", "Я люблю читать."),
      P("I play football at the weekend.", "По выходным я играю в футбол."),
      P("I can swim.", "Я умею плавать."),
      P("I can't dance.", "Я не умею танцевать."),
      P("What do you do in your free time?", "Что ты делаешь в свободное время?"),
      P("I listen to music every day.", "Я слушаю музыку каждый день."),
      P("I sometimes watch films.", "Иногда я смотрю фильмы."),
      P("My hobby is cooking.", "Моё хобби — готовка."),
      P("Let's go to the park!", "Пойдём в парк!"),
      P("I want to speak English well.", "Я хочу хорошо говорить по-английски."),
    ],
    questions: [
      Q("u10q1", "hobby", "What do you do in your free time?", "Что ты делаешь в свободное время?", ["I like ___.", "I play ___.", "I listen to ___."], "I like reading and playing football.", { profile: "hobby" }),
      Q("u10q2", "can", "What can you do?", "Что ты умеешь делать?", ["I can ___.", "I can't ___."], "I can swim, but I can't dance."),
      Q("u10q3", "open", "What do you do at the weekend?", "Что ты делаешь на выходных?", ["At the weekend I ___."], "At the weekend I see my friends."),
      Q("u10q4", "yesno", "Do you like music?", "Ты любишь музыку?", ["Yes, I do.", "No, I don't."], "Yes, I do. I love music."),
    ],
    dialogues: [
      {
        id: "d1",
        title: "Weekend plans",
        ru: "Планы на выходные",
        lines: [
          app("Hi! What do you do in your free time?", "Привет! Чем ты занимаешься в свободное время?"),
          you("I like {any}. And you?", "Я люблю … А ты?", ["I play {any}. And you?", "I listen to music. And you?"]),
          app("I like football. Can you play football?", "Я люблю футбол. Ты умеешь играть в футбол?"),
          you("Yes, I can.", "Да, умею.", ["No, I can't.", "Yes, I can. I love football."]),
          app("Let's play on Saturday!", "Давай сыграем в субботу!"),
          you("Great idea! See you on Saturday.", "Отличная идея! Увидимся в субботу.", ["OK! See you on Saturday.", "Great! See you."]),
        ],
      },
    ],
    talk: {
      stage: 4,
      title: "My weekend",
      sample: "In my free time I like reading. I can swim. At the weekend I play football with my friends.",
      ru: "Расскажите о свободном времени и выходных: хобби, что умеете, что делаете на выходных, с кем.",
      frame: "In my free time I like ___. I can ___. At the weekend I ___. I often ___ with my friends.",
      minSentences: 5,
      checklist: [
        { label: "Хобби", re: "(?:like|love|enjoy) [a-z]+|hobby|i play|i listen" },
        { label: "Что умеете — I can…", re: "i can" },
        { label: "Выходные", re: "weekend|saturday|sunday" },
        { label: "С кем", re: "friends|family|brother|sister|mother|father" },
      ],
    },
  },
];

// Build Your Speaking: four steps from single words to a short story.
export const BUILD_STAGES = [
  { stage: 1, title: "Короткие ответы", en: "Short answers", ru: "Отвечайте 1–3 словами: «Aziz», «From Tashkent», «Twenty».", require: "short" },
  { stage: 2, title: "Полные предложения", en: "Full sentences", ru: "Отвечайте целым предложением: «My name is Aziz».", require: "full" },
  { stage: 3, title: "Три предложения", en: "Mini talk", ru: "Расскажите о чём-то в трёх предложениях по шаблону.", require: "talk" },
  { stage: 4, title: "Небольшой рассказ", en: "Short story", ru: "Рассказ из 4–6 предложений по плану.", require: "talk" },
];

export const DAYS_PER_UNIT = 3;
export const TOTAL_DAYS = UNITS.length * DAYS_PER_UNIT;

export const DAY_NAMES = ["Новое", "Практика", "Говорим!"];

export function dayId(unitIndex, day) {
  return `${UNITS[unitIndex].id}d${day}`;
}

// The daily lesson: about 10 minutes, mixing all six skills.
export function lessonSteps(unitIndex, day) {
  const unit = UNITS[unitIndex];
  const sound = SOUNDS[unit.sound];
  const steps = [];
  const qs = unit.questions;
  if (day === 0) {
    steps.push({ kind: "intro", unit, day });
    steps.push({ kind: "words", words: unit.words.slice(0, 8), unit });
    unit.phrases.slice(0, 4).forEach((item) => steps.push({ kind: "repeat", item }));
    qs.slice(0, 2).forEach((item) => steps.push({ kind: "qa", item, mode: "frames" }));
    steps.push({ kind: "sound-intro", set: sound });
    sound.words.slice(0, 2).forEach((word) => steps.push({ kind: "sound-word", set: sound, word }));
  } else if (day === 1) {
    steps.push({ kind: "intro", unit, day });
    unit.phrases.slice(4, 8).forEach((item) => steps.push({ kind: "repeat", item }));
    steps.push({ kind: "dialogue", item: unit.dialogues[0], mode: "text" });
    qs.slice(2, 4).forEach((item) => steps.push({ kind: "qa", item, mode: "frames" }));
    if (sound.pairs.length) sound.pairs.slice(0, 2).forEach((pair) => steps.push({ kind: "sound-pair", set: sound, pair }));
    else sound.words.slice(2, 4).forEach((word) => steps.push({ kind: "sound-word", set: sound, word }));
    steps.push({ kind: "sound-sentence", set: sound });
  } else {
    steps.push({ kind: "intro", unit, day });
    unit.phrases.slice(8, 10).forEach((item) => steps.push({ kind: "repeat", item }));
    steps.push({ kind: "dialogue", item: unit.dialogues[unit.dialogues.length - 1], mode: "hint" });
    qs.slice(0, 2).forEach((item) => steps.push({ kind: "qa", item, mode: "open" }));
    // Spaced review: one question from an earlier unit.
    if (unitIndex > 0) {
      const prev = UNITS[(unitIndex * 7 + day) % unitIndex];
      steps.push({ kind: "qa", item: prev.questions[unitIndex % prev.questions.length], mode: "open", review: true });
    }
    if (unit.talk) steps.push({ kind: "talk", task: unit.talk });
    else qs.slice(0, 2).forEach((item) => steps.push({ kind: "qa", item, mode: "full" }));
  }
  steps.push({ kind: "summary", unit, day });
  return steps;
}

// Every question up to (and including) a unit — for quick-fire practice.
export function questionsUpTo(unitIndex) {
  return UNITS.slice(0, unitIndex + 1).flatMap((u) => u.questions.filter((q) => q.type !== "count" && q.type !== "greeting"));
}

export function allTalkTasks() {
  return UNITS.filter((u) => u.talk).map((u) => ({ unit: u, task: u.talk }));
}
