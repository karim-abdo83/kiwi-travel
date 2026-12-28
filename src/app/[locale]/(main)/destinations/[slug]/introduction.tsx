import { toPlainText } from "@/lib/destination-seo/rich-text";

export type Locale = "en" | "tr" | "ru";
type ContentLocale = Locale | "de";

export type PageSlug =
  | "sharm-el-sheikh-day-tours"
  | "hurghada-day-tours"
  | "cairo-day-tours"
  | "marsa-alam-day-tours"
  | "dahab-day-tours";

export type ContentSection = {
  title: string;
  items: string[];
};

export type FaqItem = {
  question: string;
  answer: string;
};

export type PageExtraContent = {
  sections: ContentSection[];
  faq: FaqItem[];
};

type GeneralFaqCategory = "cancellation" | "refund";

type GeneralFaqItem = FaqItem & {
  category: GeneralFaqCategory;
};

const SHARED_FAQ_DESTINATION_SLUGS = new Set([
  // Egypt
  "sharm-el-sheikh-day-tours",
  "hurghada-day-tours",
  "cairo-day-tours",
  "marsa-alam-day-tours",
  // Turkey
  "antalya-day-tours",
  "belek-day-tours",
  "kemer-day-tours",
  "alanya-day-tours",
]);

const GENERAL_DESTINATION_FAQS: Record<Locale, GeneralFaqItem[]> & {
  de?: GeneralFaqItem[];
} = {
  en: [
    {
      category: "cancellation",
      question: "What is the cancellation policy?",
      answer: `At Karim Tour, we strive to offer one of the most flexible cancellation policies possible. Most of our tours can be cancelled free of charge up to 12 hours before departure.

However, some tours require earlier notice. These include:
- Flights and flight-inclusive tours
- Tours in another country
- Private (individual) tours

For these services, cancellation must be requested at least 48 hours before the scheduled departure.`,
    },
    {
      category: "refund",
      question: "What is the refund policy?",
      answer: `Around 90% of our tours require no prepayment, and payment is made on the day of the tour.

If a prepayment is required, the following conditions apply:
- Flight tickets: If the airline ticket has already been issued, refunds are subject to the airline’s cancellation policy.
- International tours: A cancellation fee of up to 20% may apply if your seat has already been reserved with our partners.
- Late cancellations or no-shows: If you cancel at the time of the tour or do not inform us in advance, any prepaid amount is non-refundable.

If you have any questions regarding cancellations or refunds, please contact our support team before booking. We will be happy to assist you.`,
    },
  ],
  de: [
    {
      category: "cancellation",
      question: "Welche Stornierungsbedingungen gelten?",
      answer: `Bei Karim Tour möchten wir möglichst flexible Stornierungsbedingungen anbieten. Die meisten Ausflüge können bis zu 12 Stunden vor Abfahrt kostenlos storniert werden.

Für einige Leistungen gilt eine längere Frist:
- Flüge und Ausflüge mit Flug
- Ausflüge in andere Länder
- Private Ausflüge

Für diese Leistungen muss die Stornierung mindestens 48 Stunden vor der geplanten Abfahrt beantragt werden.`,
    },
    {
      category: "refund",
      question: "Welche Erstattungsbedingungen gelten?",
      answer: `Bei rund 90 % unserer Ausflüge ist keine Vorauszahlung erforderlich. Sie bezahlen am Tag des Ausflugs.

Wenn eine Vorauszahlung erforderlich ist, gelten folgende Bedingungen:
- Flugtickets: Wurde das Ticket bereits ausgestellt, richtet sich die Erstattung nach den Stornierungsbedingungen der Fluggesellschaft.
- Auslandsreisen: Wenn Ihr Platz bereits bei unseren Partnern reserviert wurde, kann eine Stornierungsgebühr von bis zu 20 % anfallen.
- Kurzfristige Stornierungen oder Nichterscheinen: Wenn Sie zum vorgesehenen Ausflugsbeginn stornieren oder uns vorher nicht informieren, ist die Vorauszahlung nicht erstattungsfähig.

Bei Fragen zu Stornierungen oder Erstattungen hilft Ihnen unser Kundenservice vor der Buchung gerne weiter.`,
    },
  ],
  ru: [
    {
      category: "cancellation",
      question: "Какая у вас политика отмены?",
      answer: `В Karim Tour мы стараемся предложить максимально удобные условия отмены бронирования. Большинство наших экскурсий можно отменить бесплатно не позднее чем за 12 часов до начала.

Однако для некоторых услуг действуют другие правила. К ним относятся:
- авиабилеты и экскурсии с перелётом;
- экскурсии в другие страны;
- индивидуальные (частные) экскурсии.

В таких случаях об отмене необходимо сообщить не менее чем за 48 часов до начала экскурсии.`,
    },
    {
      category: "refund",
      question: "Какая у вас политика возврата?",
      answer: `Примерно в 90% наших туров предоплата не требуется: оплата производится в день тура.

Если предоплата была внесена во время бронирования, действуют следующие условия:
- Авиабилеты: если билет уже был выдан, возврат средств осуществляется в соответствии с правилами авиакомпании.
- Туры в другие страны: до 20% от стоимости тура может быть удержано, если место уже забронировано через наших партнёров.
- Поздняя отмена или неявка: если вы отменяете тур в запланированное время начала или не уведомляете нас заранее, предоплата не возвращается.

Если у вас есть вопросы о нашей политике отмены или возврата средств, пожалуйста, [свяжитесь с нашей службой поддержки](contact:whatsapp) до бронирования. Мы будем рады вам помочь.`,
    },
  ],
  tr: [
    {
      category: "cancellation",
      question: "İptal politikası nedir?",
      answer:
        "Turlarımızın çoğu, tur başlangıcından 12 saat öncesine kadar ücretsiz iptal edilebilir. Uçuş içeren, başka bir ülkede düzenlenen veya özel turlarda iptal talebi en az 48 saat önce iletilmelidir.",
    },
    {
      category: "refund",
      question: "İade politikası nedir?",
      answer:
        "Turlarımızın yaklaşık %90'ında ön ödeme gerekmez. Ön ödeme yapılan rezervasyonlarda uçak bileti, uluslararası tur, geç iptal ve tura katılmama koşullarına göre kesinti uygulanabilir. Ayrıntılar için rezervasyondan önce destek ekibimizle iletişime geçebilirsiniz.",
    },
  ],
};

const GENERAL_FAQ_CATEGORY_PATTERNS: Record<
  ContentLocale,
  Record<GeneralFaqCategory, RegExp>
> = {
  en: {
    cancellation: /\b(cancel|cancellation)\b/i,
    refund: /\b(refund|refundable|money back)\b/i,
  },
  ru: {
    cancellation: /(отмен|аннулир)/i,
    refund: /(возврат|вернут.*деньг)/i,
  },
  tr: {
    cancellation: /(iptal)/i,
    refund: /(iade|geri ödeme)/i,
  },
  de: {
    cancellation: /(stornierung|stornieren|absage)/i,
    refund: /(erstattung|rückzahlung)/i,
  },
};

const appendGeneralFaqs = (
  faq: FaqItem[],
  locale: ContentLocale,
): FaqItem[] => {
  const patterns =
    GENERAL_FAQ_CATEGORY_PATTERNS[
      GENERAL_DESTINATION_FAQS[locale] ? locale : "en"
    ];
  const existingQuestions = faq.map((item) => item.question);
  const generalFaqs = (
    GENERAL_DESTINATION_FAQS[locale] ?? GENERAL_DESTINATION_FAQS.en
  ).filter(
    ({ category }) =>
      !existingQuestions.some((question) => patterns[category].test(question)),
  );

  return [
    ...faq,
    ...generalFaqs.map(({ question, answer }) => ({ question, answer })),
  ];
};

// Partial: a page can have content in some locales only (Dahab: RU only). Missing locale → English → none.
export const PAGE_INTROS: Record<
  PageSlug,
  Partial<Record<Locale, string>> & { de?: string }
> = {
  "sharm-el-sheikh-day-tours": {
    de: `Bei Tagesausflügen ab Scharm El-Scheich können Sie Ägypten bequem entdecken. Freuen Sie sich auf Bootsfahrten auf dem Roten Meer, Tauchausflüge, Wüstensafaris auf dem Sinai und Kulturreisen nach Kairo, Luxor, Jerusalem und Petra.`,
    ru: `Экскурсии из Шарм эль Шейха — это лучший способ открыть для себя Египет ярко и комфортно. Шарм эль Шейх (его также пишут Шарм-эш-Шейх) находится на юге Синая, и отсюда удобно ехать к морю, в пустыню и в другие страны. Мы предлагаем морские прогулки по Красному морю, сафари по Синаю, дайвинг и исторические поездки в Каир, Луксор, Иерусалим и Петру.

Чаще всего выбирают [Каир на самолёте](trip:cairo-by-flight-over-day-from-sharm), [Петру](trip:petra-jordan-day-trip-from-sharm), [Белый остров и Рас-Мохаммед](trip:white-island-and-ras-mohamed-boat-tour) и [Цветной каньон](trip:egypt-sinai-colored-canyon-blue-hole-safari).`,
    en: `Sharm El Sheikh Day Tours are the perfect way to explore Egypt in comfort. Enjoy Red Sea cruises, diving, Sinai desert safaris, and cultural trips to Cairo, Luxor, Jerusalem, and Petra.`,
    tr: `Şarm El-Şeyh turları, Mısır’ı konforlu keşfetmenin yoludur. Kızıldeniz tekne turları, dalış, Sina safarileri ve Kahire, Luksor, Kudüs ile Petra gezileri sunuyoruz.`,
  },
  "hurghada-day-tours": {
    ru: `Экскурсии из Хургады — это возможность увидеть Египет во всём многообразии: от коралловых рифов до древних храмов Луксора и Каира. Вас ждут морские прогулки, сафари и VIP-отдых.

Для первого раза подойдут [остров Парадайз](trip:paradise-island-hula-hula-beach-from-hurghada), [Оранж Бей](trip:orange-bay-island-tour-from-hurghada), [Луксор с Долиной Царей](trip:luxor-overday-from-hurghada), [Каир и пирамиды](trip:cairo-grand-museum-pyramids-tour-from-hurghada) и [сафари на квадроциклах](trip:quad-safari-in-hurghada).`,
    en: `Hurghada Day Tours offer a mix of Red Sea relaxation and ancient history. Enjoy snorkeling, desert adventures, and unforgettable trips to Luxor and Cairo.`,
    tr: `Hurghada turları, Kızıldeniz ve Antik Mısır tarihini birleştirir. Şnorkel, çöl maceraları ve Luksor ile Kahire'ye unutulmaz geziler sizi bekliyor.`,
  },
  "cairo-day-tours": {
    ru: `Экскурсии из Каира — это путешествие в сердце истории. Пирамиды Гизы, Сфинкс, музеи и вечерние круизы по Нилу откроют вам настоящий Египет.`,
    en: `Cairo Day Tours take you to the heart of history. The Pyramids of Giza, the Sphinx, museums, and Nile cruises reveal the real Egypt.`,
    tr: `Kahire turları sizi tarihin kalbine götürür. Giza Piramitleri, Sfenks, müzeler ve Nil turları ile gerçek Mısır'ı keşfedin.`,
  },
  "marsa-alam-day-tours": {
    ru: `Экскурсии из Марса-Алама — выбор для любителей нетронутой природы. Регион славится лучшими рифами, морскими коровами и дельфинами.`,
    en: `Marsa Alam Day Tours are for nature lovers. The region is famous for pristine reefs, dugongs, and dolphins in their natural habitat.`,
    tr: `Marsa Alam turları doğa severler içindir. Bölge, el değmemiş resifleri, deniz inekleri ve yunusları ile ünlüdür.`,
  },
  // Rich text: `[label](trip:<slug>)` links, blank lines split paragraphs.
  "dahab-day-tours": {
    ru: `Экскурсии из Дахаба — это горы, пустыня и Красное море в одной поездке на Синай. Отсюда можно подняться на [гору Моисея](trip:mosess-mount-from-dahab), пройти по [Цветному каньону](trip:excursion-colors-of-sinai-from-dahab), поплавать с маской у Голубой дыры или съездить в [Петру](trip:petra-jordan-day-trip-from-dahab). Дахаб стоит на берегу Акабского залива, на востоке полуострова, поэтому до рифов и каньонов отсюда близко.

Мы проводим туры и однодневные экскурсии из Дахаба с трансфером: забираем гостей из отелей и привозим обратно. Большинство экскурсий можно оплатить в день поездки, без предоплаты.`,
  },
};

export const GLOBAL_EXTRA_CONTENT: Record<
  PageSlug,
  Partial<Record<Locale, PageExtraContent>> & { de?: PageExtraContent }
> = {
  "sharm-el-sheikh-day-tours": {
    ru: {
      sections: [
        {
          title: "Почему выбирают наши туры в Шарме?",
          items: [
            "Лицензированные гиды",
            "Страховка включена во все поездки",
            "Трансфер из любого отеля города",
            "Групповые и VIP форматы",
          ],
        },
      ],
      faq: [
        {
          question: "Нужна ли виза для экскурсий из Шарм-эль-Шейха?",
          answer:
            "Для большинства морских прогулок и сафари достаточно бесплатного Синайского штампа. Для поездок в [Каир](trip:cairo-by-flight-over-day-from-sharm) или [Луксор](trip:luxor-by-plane-from-sharm) требуется полноценная египетская виза ($25), которую мы поможем оформить по приезде или в аэропорту.",
        },
        {
          question: "Безопасно ли ехать в Иерусалим или Петру из Шарма?",
          answer:
            "Да, [экскурсия в Иерусалим](trip:jerusalem-from-sharm-elsheiakh) и [экскурсия в Петру](trip:petra-jordan-day-trip-from-sharm) — одни из самых популярных маршрутов. Мы работаем с официальными перевозчиками, обеспечиваем полное сопровождение на границе и страховку на протяжении всего пути.",
        },
        {
          question: "Как забронировать экскурсию и нужно ли платить заранее?",
          answer:
            "Вы можете забронировать тур онлайн через наш сайт или WhatsApp. Для большинства групповых экскурсий предоплата не требуется — вы платите гиду при посадке в трансфер.",
        },
        {
          question: "Какая погода в Шарм-эль-Шейхе лучше для экскурсий?",
          answer:
            "[Морские прогулки](trip:white-island-and-ras-mohamed-boat-tour) и [дайвинг](trip:diving-in-sharm-el-sheikh) актуальны круглый год. Для поездок в Каир или Луксор идеальное время — с октября по май, когда нет сильной жары.",
        },
        {
          question: "Включен ли трансфер из отелей Набк или Хадаба?",
          answer:
            "Да, мы предоставляем бесплатный трансфер из всех районов Шарм-эль-Шейха, включая Набк, Наама Бей и Хадабу. Нужен трансфер из аэропорта? Смотрите [трансфер из аэропорта Шарм эль Шейха в отель](trip:transfer-from-to-airport-sharm-elsheikh).",
        },
      ],
    },
    en: {
      sections: [
        {
          title: "Why book with us in Sharm?",
          items: [
            "Licensed multilingual guides",
            "Insurance included",
            "Door-to-door hotel transfers",
            "Best price guarantee",
          ],
        },
      ],
      faq: [
        {
          question: "Do I need a visa for Sharm El Sheikh excursions?",
          answer:
            "For sea trips and desert safaris, the 'Sinai Only' stamp is free and sufficient. For Cairo or Luxor tours, a standard Egyptian visa is required, which we can assist you with.",
        },
        {
          question: "Is it safe to visit Jerusalem or Petra from Sharm?",
          answer:
            "Yes, these are highly regulated daily tours. We handle all border formalities and provide professional guides and secure transportation.",
        },
        {
          question: "How can I book a tour and what are the payment options?",
          answer:
            "Booking is easy via our website. We accept cash (USD, EUR, GBP, EGP) on the day of the tour or online payments for private VIP bookings.",
        },
        {
          question: "Are airport transfers and hotel pickups included?",
          answer:
            "All our day tours include round-trip transfers from any hotel in Sharm El Sheikh at no extra cost.",
        },
        {
          question: "What is the best time for diving and snorkeling?",
          answer:
            "The Red Sea is great year-round, but water visibility is best from April to October. Wetsuits are provided during winter months.",
        },
      ],
    },
    de: {
      sections: [
        {
          title: "Warum bei uns in Scharm El-Scheich buchen?",
          items: [
            "Lizenzierte, mehrsprachige Reiseleitung",
            "Versicherung inklusive",
            "Transfer direkt ab und bis zum Hotel",
            "Bestpreisgarantie",
          ],
        },
      ],
      faq: [
        {
          question: "Brauche ich für Ausflüge ab Scharm El-Scheich ein Visum?",
          answer:
            "Für Bootsausflüge und Wüstensafaris genügt der kostenlose Einreisestempel „Sinai Only“. Für Ausflüge nach Kairo oder Luxor benötigen Sie ein reguläres ägyptisches Visum. Wir helfen Ihnen gerne bei der Beantragung.",
        },
        {
          question:
            "Ist ein Ausflug von Scharm El-Scheich nach Jerusalem oder Petra sicher?",
          answer:
            "Ja, diese Tagesausflüge unterliegen strengen Vorschriften. Wir übernehmen die Grenzformalitäten und sorgen für professionelle Reiseleitung und sichere Beförderung.",
        },
        {
          question:
            "Wie kann ich einen Ausflug buchen und welche Zahlungsmöglichkeiten gibt es?",
          answer:
            "Sie können bequem über unsere Website buchen. Am Tag des Ausflugs akzeptieren wir Bargeld in USD, EUR, GBP und EGP. Private VIP-Buchungen können Sie online bezahlen.",
        },
        {
          question:
            "Sind Flughafentransfers und die Abholung vom Hotel inbegriffen?",
          answer:
            "Bei allen Tagesausflügen sind die Hin- und Rückfahrt ab jedem Hotel in Scharm El-Scheich ohne Aufpreis inbegriffen.",
        },
        {
          question: "Wann ist die beste Zeit zum Tauchen und Schnorcheln?",
          answer:
            "Das Rote Meer eignet sich das ganze Jahr über zum Tauchen und Schnorcheln. Die beste Sicht unter Wasser haben Sie von April bis Oktober. In den Wintermonaten stellen wir Neoprenanzüge zur Verfügung.",
        },
      ],
    },
    tr: {
      sections: [
        {
          title: "Neden Şarm El-Şeyh turlarımızı seçmelisiniz?",
          items: [
            "Lisanslı rehberler",
            "Sigortalı turlar",
            "Otelden transfer",
            "Türkçe destek",
          ],
        },
      ],
      faq: [
        {
          question: "Şarm El-Şeyh turları için vize gerekiyor mu?",
          answer:
            "Deniz turları ve safari turları için ücretsiz 'Sinai Only' damgası yeterlidir. Kahire turları için Mısır vizesi gereklidir.",
        },
        {
          question: "Ödeme yöntemleri nelerdir? Ön ödeme gerekiyor mu?",
          answer:
            "Online rezervasyon yapabilirsiniz. Çoğu turumuzda ön ödeme gerekmez, ödemeyi tur günü araçta yapabilirsiniz.",
        },
        {
          question: "Kudüs veya Petra turları güvenli mi?",
          answer:
            "Evet, her gün düzenlenen resmi turlardır. Tüm sınır geçiş işlemleriniz rehberlerimiz tarafından yönetilir.",
        },
        {
          question: "Transferler fiyata dahil mi?",
          answer:
            "Evet, tüm Şarm El-Şeyh otellerinden gidiş-dönüş transfer fiyata dahildir.",
        },
        {
          question: "Çocuklar için indirim var mı?",
          answer:
            "Evet, 6-12 yaş arası çocuklar için %50 indirim uygulanmaktadır, 0-5 yaş arası ise ücretsizdir.",
        },
      ],
    },
  },
  "hurghada-day-tours": {
    ru: {
      sections: [
        {
          title: "Чем заняться в Хургаде: лучшие экскурсии",
          items: [
            "[Экскурсия в Луксор из Хургады](trip:luxor-overday-from-hurghada): Долина царей и Карнак за один день, всего 4 часа в пути",
            "Экскурсия в Каир из Хургады: [пирамиды Гизы](trip:cairo-grand-museum-pyramids-tour-from-hurghada) на автобусе или [на самолёте](trip:cairo-by-flight-over-day-from-hurghada)",
            "«Египетские Мальдивы»: [остров Парадайз](trip:paradise-island-hula-hula-beach-from-hurghada) и [Оранжевый остров (Оранж Бей)](trip:orange-bay-island-tour-from-hurghada)",
            "[Сафари в Хургаде](trip:super-safari-in-hurghada) и [квадроциклы](trip:quad-safari-in-hurghada) по пустыне с трансфером из отеля",
            "[Дайвинг в Хургаде](trip:diving-tour-from-hurghada) и снорклинг на рифах Красного моря",
            "[Обзорная экскурсия по Хургаде](trip:hurghada-city-tour) и [плавание с дельфинами](trip:swimming-with-dolphins-in-hurghada)",
          ],
        },
      ],
      faq: [
        {
          question: "Сколько длится дорога из Хургады в Луксор?",
          answer:
            "[Поездка в Луксор](trip:luxor-overday-from-hurghada) занимает около 4 часов в одну сторону. Мы выезжаем рано утром на комфортабельных автобусах с кондиционером, чтобы успеть до жары.",
        },
        {
          question: "Можно ли поплавать с дельфинами в открытом море?",
          answer:
            "Да, мы предлагаем [экскурсию в «Дом Дельфинов»](trip:boat-trip-to-dolphin-house-from-hurghada), где вероятность встретить их в естественной среде составляет более 90%.",
        },
        {
          question: "Включено ли снаряжение для снорклинга в стоимость?",
          answer:
            "Да, маски, ласты и спасательные жилеты всегда включены в стоимость морских прогулок — например, на [остров Парадайз](trip:paradise-island-hula-hula-beach-from-hurghada) или [Оранж Бей](trip:orange-bay-island-tour-from-hurghada). Наш персонал поможет правильно их подобрать.",
        },
        {
          question: "Какая валюта принимается для оплаты?",
          answer:
            "Вы можете платить в долларах, евро или египетских фунтах. Также возможна оплата переводом на карту.",
        },
        {
          question: "Какие экскурсии из Хургады подходят для детей?",
          answer:
            "Самые популярные семейные туры — это [аквариум](trip:hurghada-grand-aquarium-tour), [прогулка на батискафе](trip:sea-scope-tour-in-hurghada) и шоу дельфинов.",
        },
      ],
    },
    en: {
      sections: [
        {
          title: "Things to do in Hurghada: top excursions",
          items: [
            "[Luxor day trip from Hurghada](trip:luxor-overday-from-hurghada): Valley of the Kings and Karnak, only 4 hours away",
            "Cairo day trip from Hurghada: [Pyramids of Giza](trip:cairo-grand-museum-pyramids-tour-from-hurghada) by bus or [by plane](trip:cairo-by-flight-over-day-from-hurghada)",
            "Red Sea islands: [Paradise Island (Hula Hula)](trip:paradise-island-hula-hula-beach-from-hurghada) and [Orange Bay](trip:orange-bay-island-tour-from-hurghada)",
            "[Hurghada desert safari](trip:super-safari-in-hurghada) and [quad biking](trip:quad-safari-in-hurghada) with hotel pickup",
            "[Diving in Hurghada](trip:diving-tour-from-hurghada) and snorkeling on Red Sea reefs",
            "[Hurghada city tour](trip:hurghada-city-tour) and [Dolphin House boat trip](trip:boat-trip-to-dolphin-house-from-hurghada)",
          ],
        },
      ],
      faq: [
        {
          question: "How long is the trip from Hurghada to Luxor?",
          answer:
            "The drive to [Luxor](trip:luxor-overday-from-hurghada) takes approximately 4 hours. We use modern, air-conditioned vans and buses to ensure a comfortable journey.",
        },
        {
          question: "Is lunch provided during full-day tours?",
          answer:
            "Yes, all our full-day trips ([Luxor](trip:luxor-overday-from-hurghada), [Cairo](trip:cairo-grand-museum-pyramids-tour-from-hurghada) and sea trips) include a buffet lunch. Drinks are also provided on boat tours.",
        },
        {
          question: "Do you offer private boat rentals or VIP tours?",
          answer:
            "Yes, we specialize in [private yacht rentals](trip:vip-private-boat-in-hurghada) for families and VIP excursions to Luxor or Cairo with private guides.",
        },
        {
          question: "Can I pay with credit card?",
          answer:
            "Online payments are available via our website, or you can pay cash on the day of the trip.",
        },
      ],
    },
    tr: {
      sections: [
        {
          title: "Hurghada Tur Avantajları",
          items: [
            "En iyi dalış noktaları",
            "Luksor'a en yakın konum",
            "Uygun fiyatlı grup turları",
          ],
        },
      ],
      faq: [
        {
          question: "Hurghada'dan Luksor ne kadar sürüyor?",
          answer:
            "Yolculuk yaklaşık 4 saat sürmektedir. Konforlu ve klimalı araçlarla ulaşım sağlıyoruz.",
        },
        {
          question: "Yunuslarla yüzme turu var mı?",
          answer:
            "Evet, 'Dolphin House' turumuzla yunusları doğal ortamlarında görebilir ve onlarla yüzebilirsiniz.",
        },
        {
          question: "Şnorkel ekipmanları için ek ücret ödenir mi?",
          answer:
            "Hayır, tüm deniz turlarımızda maske, palet ve can yeleği fiyata dahildir.",
        },
        {
          question: "Otel transferi dahil mi?",
          answer:
            "Evet, Hurghada içindeki tüm bölgelerden (Sahl Hasheesh, Makadi dahil) transfer sağlıyoruz.",
        },
        {
          question: "Tur fiyatları ne kadar?",
          answer:
            "Fiyatlarımız tura göre değişmekle birlikte piyasadaki en rekabetçi fiyat garantisini sunuyoruz.",
        },
      ],
    },
  },
  "cairo-day-tours": {
    ru: {
      sections: [
        {
          title: "Ваш идеальный день в Каире",
          items: [
            "Пирамиды без очередей",
            "Трансфер из аэропорта или отеля",
            "Опытные египтологи",
          ],
        },
      ],
      faq: [
        {
          question: "В какое время лучше посещать Пирамиды Гизы?",
          answer:
            "Мы рекомендуем начинать экскурсию в 8:00-9:00 утра. Это позволит избежать полуденного зноя и больших туристических групп.",
        },
        {
          question: "Нужно ли покупать билеты в музеи отдельно?",
          answer:
            "В стоимость наших туров 'все включено' билеты в Каирский музей и на территорию Пирамид уже входят.",
        },
        {
          question: "Можно ли заказать экскурсию в Каир из аэропорта?",
          answer:
            "Да, мы организуем туры для транзитных пассажиров с подачей машины прямо к выходу из терминала аэропорта Каира.",
        },
        {
          question: "Есть ли женские гиды для индивидуальных туров?",
          answer:
            "Да, по запросу мы можем предоставить профессионального гида-женщину для вашего комфорта.",
        },
        {
          question: "Входит ли прогулка по Нилу в программу?",
          answer:
            "В стандартный тур входит обед в ресторане с видом на Нил. По желанию можно добавить прогулку на фелюге (традиционной лодке).",
        },
      ],
    },
    en: {
      sections: [
        {
          title: "Cairo Tour Benefits",
          items: [
            "Skip-the-line pyramid access",
            "Expert Egyptologist guides",
            "Private or group options",
          ],
        },
      ],
      faq: [
        {
          question: "Can we go inside the Great Pyramid?",
          answer:
            "Yes, you can buy an extra ticket at the entrance to explore the interior of the Great Pyramid of Khufu.",
        },
        {
          question: "Is Cairo safe for tourists?",
          answer:
            "Cairo is very safe for international travelers. Our guides stay with you throughout the tour to ensure a smooth experience.",
        },
        {
          question: "What should I wear for a Cairo day tour?",
          answer:
            "We recommend comfortable walking shoes and modest clothing. In summer, light cotton fabrics and hats are essential.",
        },
        {
          question: "Is the Grand Egyptian Museum (GEM) open?",
          answer:
            "The GEM is partially open for limited tours. We can include it in your itinerary depending on current availability.",
        },
        {
          question: "Do you offer airport layover tours?",
          answer:
            "Yes, we specialize in 4 to 8-hour tours starting and ending at Cairo International Airport.",
        },
      ],
    },
    tr: {
      sections: [
        {
          title: "Kahire Turu Detayları",
          items: [
            "Piramitlere hızlı giriş",
            "Uzman rehberler",
            "Havaalanı transferi",
          ],
        },
      ],
      faq: [
        {
          question: "Piramitlerin içine girmek mümkün mü?",
          answer:
            "Evet, piramitlerin içine girmek için giriş kapısında ekstra bilet almanız gerekmektedir.",
        },
        {
          question: "Kahire turu ne kadar sürer?",
          answer:
            "Tam günlük bir Kahire turu genellikle 8-10 saat sürmektedir.",
        },
        {
          question: "Havaalanından karşılama yapıyor musunuz?",
          answer:
            "Evet, Kahire Havalimanı'ndan transfer ve günübirlik turlarımız mevcuttur.",
        },
        {
          question: "Rehberleriniz hangi dilleri konuşuyor?",
          answer:
            "İngilizce, Rusça ve talep üzerine Türkçe konuşan uzman rehberlerimiz bulunmaktadır.",
        },
        {
          question: "Nil Nehri'nde akşam yemeği turu var mı?",
          answer:
            "Evet, canlı müzik ve dans gösterileri eşliğinde Nil Nehri akşam yemeği turları düzenliyoruz.",
        },
      ],
    },
  },
  "marsa-alam-day-tours": {
    ru: {
      sections: [
        {
          title: "Марса-Алам: Рай для дайверов",
          items: [
            "Встреча с морской коровой (Дюгонь)",
            "Бухта Абу Даббаб",
            "Нетронутые кораллы",
          ],
        },
      ],
      faq: [
        {
          question: "Где 100% можно увидеть больших черепах?",
          answer:
            "Бухта Абу Даббаб — лучшее место. Черепахи здесь живут постоянно, их можно увидеть даже на мелководье.",
        },
        {
          question: "Как увидеть морскую корову (дюгоня)?",
          answer:
            "Мы организуем специальные морские прогулки в бухту Марса-Мубарак, где дюгони чаще всего выходят на кормление.",
        },
        {
          question: "Далеко ли ехать из Марса-Алама в Луксор?",
          answer:
            "Дорога занимает около 5 часов. Это длинный путь, поэтому мы используем только индивидуальные трансферы или минивэны повышенной комфортности.",
        },
        {
          question: "Есть ли в Марса-Аламе шопинг и рынки?",
          answer:
            "Марса-Алам — это тихий курорт. За покупками и сувенирами лучше всего отправиться в Порт-Галиб.",
        },
        {
          question: "Подходит ли Марса-Алам для новичков в снорклинге?",
          answer:
            "Да, во многих бухтах пологий песчаный вход, что идеально подходит для детей и тех, кто не умеет плавать.",
        },
      ],
    },
    en: {
      sections: [
        {
          title: "Marsa Alam Highlights",
          items: [
            "Dugong (Sea Cow) spotting",
            "Abu Dabbab turtles",
            "Pristine snorkeling spots",
          ],
        },
      ],
      faq: [
        {
          question: "Where is the best spot to see Dugongs?",
          answer:
            "The best chance to see the Dugong (Sea Cow) is at Marsa Mubarak bay on our specialized boat trips.",
        },
        {
          question: "Can I do a day trip to Luxor from Marsa Alam?",
          answer:
            "Yes, but it's a 5-hour drive each way. We recommend a private tour to make the journey faster and more flexible.",
        },
        {
          question: "Are the reefs in Marsa Alam better than Sharm?",
          answer:
            "Many divers believe so! The reefs here are less crowded and better preserved, with more marine life diversity.",
        },
        {
          question: "Is snorkeling equipment provided?",
          answer:
            "Yes, all our sea excursions include free use of masks, snorkels, and life jackets.",
        },
        {
          question: "Is there an airport in Marsa Alam?",
          answer:
            "Yes, Marsa Alam has its own international airport (RMF), and we provide transfers to all surrounding hotels.",
        },
      ],
    },
    tr: {
      sections: [
        {
          title: "Marsa Alam Keşif Turları",
          items: [
            "Deniz ineği gözlemi",
            "Abu Dabbab kaplumbağaları",
            "Sakin atmosfer",
          ],
        },
      ],
      faq: [
        {
          question: "Deniz kaplumbağalarını nerede görebiliriz?",
          answer:
            "Abu Dabbab koyu, dev deniz kaplumbağalarını görmek için dünyanın en iyi yerlerinden biridir.",
        },
        {
          question: "Marsa Alam'dan Luksor turu yapılıyor mu?",
          answer:
            "Evet, Marsa Alam'dan Luksor'a özel transferli günlük turlar düzenliyoruz.",
        },
        {
          question: "Dalış yapmak için lisans gerekiyor mu?",
          answer:
            "Deneme dalışları (Intro Dive) için lisans gerekmez; profesyonel eğitmenlerimiz size eşlik eder.",
        },
        {
          question: "Bölgede gece hayatı var mı?",
          answer:
            "Marsa Alam daha çok doğa ve huzur odaklıdır, ancak Port Ghalib bölgesinde restoran ve kafeler bulabilirsiniz.",
        },
        {
          question: "Dolphin House turu Marsa Alam'da var mı?",
          answer:
            "Evet, Samadai Resifi (Dolphin House) turu ile onlarca yunusla birlikte yüzme şansınız var.",
        },
      ],
    },
  },
  // RU only. Not in SHARED_FAQ_DESTINATION_SLUGS: payment and cancellation are already in these 7 questions.
  "dahab-day-tours": {
    ru: {
      sections: [],
      faq: [
        {
          question: `Как проходит подъём на гору Моисея из Дахаба?`,
          answer: `Выезд из отеля около 22:00, подъём с гидом занимает примерно 3 часа, рассвет встречаем на вершине (2285 м). Затем посещаем монастырь Святой Екатерины и к полудню возвращаемся в Дахаб.

Возьмите тёплую одежду и удобную обувь: зимой ночью бывает около нуля. Подробнее: [экскурсия на гору Моисея](trip:mosess-mount-from-dahab).`,
        },
        {
          question: `Можно ли посетить монастырь Святой Екатерины без подъёма на гору?`,
          answer: `Да, есть дневная [экскурсия в монастырь Святой Екатерины](trip:the-monastery-of-st-catherine-and-the-city-of-dahab-from-dahab) с обедом и свободным временем в Дахабе.

Плечи и колени должны быть закрыты. В дни больших христианских праздников монастырь закрыт.`,
        },
        {
          question: `Как добраться из Дахаба в Петру?`,
          answer: `На автобусе до Табы (около 130 км), затем на пароме до Акабы в Иордании и дальше в Петру. [Экскурсия в Петру](trip:petra-jordan-day-trip-from-dahab) занимает один долгий день.

В цену входят паром, сбор за иорданскую визу, входной билет, обед и русскоязычный гид. Выезд из отеля около 02:30. Нужен загранпаспорт; правила въезда в Иорданию зависят от гражданства.`,
        },
        {
          question: `Можно ли поехать на экскурсию из Дахаба в Каир на один день?`,
          answer: `Да, [на самолёте](trip:cairo-by-flight-over-day-from-dahab) с вылетом из Шарм эль Шейха. Выезд из отеля в 02:00–03:00, возвращение около 22:00.

Если хотите увидеть и Александрию, выберите [тур на 2 дня на автобусе](trip:2-day-cairo-alexandria-tour-by-bus-from-dahab).`,
        },
        {
          question: `Нужна ли виза для экскурсий из Дахаба?`,
          answer: `Для экскурсий по Дахабу и поездки в монастырь Святой Екатерины достаточно бесплатного синайского штампа. Для Каира и Луксора нужна полная египетская виза.

Для Петры платная египетская виза обычно не нужна, но нужно учитывать правила въезда в Иорданию и возвращения в Египет для вашего гражданства.`,
        },
        {
          question: `Нужно ли платить заранее?`,
          answer: `Большинство экскурсий оплачивается в день поездки. Экскурсии на самолёте в Каир и Луксор нужно оплатить полностью не позднее чем за 3 дня.`,
        },
        {
          question: `Какая у вас политика отмены?`,
          answer: `Большинство экскурсий можно отменить бесплатно за 12 часов до начала. Для туров с перелётом, поездок в другие страны и индивидуальных экскурсий — за 48 часов.`,
        },
      ],
    },
  },
};

export const getPageIntro = ({
  locale,
  slug,
}: {
  locale: string;
  slug: string;
}): string => {
  const page = PAGE_INTROS[slug as PageSlug];
  if (!page) return "";
  return page[locale as ContentLocale] || page.en || "";
};

export const getPageExtraContent = ({
  locale,
  slug,
}: {
  locale: string;
  slug: string;
}): PageExtraContent => {
  const resolvedLocale = (
    ["en", "ru", "tr", "de"].includes(locale) ? locale : "en"
  ) as ContentLocale;
  const page = GLOBAL_EXTRA_CONTENT[slug as PageSlug];
  const content = page?.[resolvedLocale] || page?.en;
  const shouldAppendGeneralFaqs = SHARED_FAQ_DESTINATION_SLUGS.has(slug);
  const faqLocale =
    resolvedLocale === "de" && slug !== "sharm-el-sheikh-day-tours"
      ? "en"
      : resolvedLocale;

  if (!content) {
    return {
      sections: [],
      faq: shouldAppendGeneralFaqs ? appendGeneralFaqs([], faqLocale) : [],
    };
  }

  return {
    ...content,
    faq: shouldAppendGeneralFaqs
      ? appendGeneralFaqs(content.faq, faqLocale)
      : content.faq,
  };
};

export const getFaqSchema = (content: PageExtraContent) => {
  if (!content.faq || content.faq.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: content.faq.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: toPlainText(item.answer),
      },
    })),
  };
};
