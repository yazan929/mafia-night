// Arabic for day. See ar.ts for the shared word list.
// Covers the role reveal, morning, day, vote, defense, tie, the Suicide's revenge, the verdict,
// game over (screens/Day.tsx) and the red "You're dead" screen (screens/Dead.tsx).
export const AR_DAY: Record<string, string> = {
  // shared bits
  You: 'أنت',
  you: 'أنت',
  ' and ': ' و',
  ', ': '، ',
  left: 'غادر',
  dead: 'ميّت',
  'You were the {role}.': 'كنتَ {role}.',
  'They were the {role}.': 'كان {role}.',
  'Day {n}': 'اليوم {n}',
  'Revote between them': 'إعادة التصويت بينهم',
  'Nobody goes out': 'لا أحد يخرج',

  // role reveal
  'Cards are being dealt': 'جارٍ توزيع البطاقات',
  'A game is starting. You’ll be dealt in next round.': 'لعبة على وشك البدء. ستدخل في الجولة القادمة.',
  'Keep it secret. Tap the card to hide it.': 'احتفظ بالسرّ. اضغط على البطاقة لإخفائها.',
  'Make sure nobody is looking, then tap your card.': 'تأكّد أن لا أحد ينظر، ثم اضغط على بطاقتك.',
  'Your family:': 'عائلتك:',
  ' (Godfather)': ' (زعيم المافيا)',
  'You work alone.': 'تعمل وحدك.',
  'In this game': 'في هذه اللعبة',
  'Ready ✓ · {ready}/{total}': 'جاهز ✓ · {ready}/{total}',
  'I’ve seen my role': 'رأيتُ دوري',

  // people board, silenced, inspector notes
  silenced: 'مُسكَت',
  away: 'غائب',
  'You’re silenced today.': 'أنت مُسكَت اليوم.',
  'Don’t say a word until night falls. You can still vote.': 'لا تنطق بكلمة حتى يحلّ الليل. ما زال بإمكانك التصويت.',
  '{names} can’t talk today.': '{names} لا يستطيع الكلام اليوم.',
  'Your investigation result': 'نتيجة تحقيقك',
  'Your investigation notes': 'ملاحظات تحقيقاتك',
  'Night {n}: {name}': 'الليلة {n}: {name}',
  MAFIA: 'مافيا',
  'NOT MAFIA': 'ليس مافيا',

  // morning
  'The city wakes up…': 'المدينة تستيقظ…',
  'Who made it through the night?': 'من نجا من الليلة؟',
  'The day starts in {s}s': 'يبدأ النهار خلال {s} ث',
  Nobody: 'لم يمت',
  'died!': 'أحد!',
  'Everyone made it through the night.': 'نجا الجميع من الليلة.',
  'were killed tonight 💀': 'قُتلتَ الليلة 💀',
  'was killed tonight 💀': 'قُتل الليلة 💀',
  'Nobody died tonight.': 'لم يمت أحد الليلة.',
  'You were found dead.': 'وُجدتَ ميّتًا.',
  '{name} was found dead.': 'وُجد {name} ميّتًا.',
  'The host will start the day': 'سيبدأ المضيف النهار',

  // day
  'Talk it out. Who’s lying?': 'تناقشوا. من يكذب؟',
  'Voting starts when the timer ends (or when the host starts it).': 'يبدأ التصويت عندما ينتهي المؤقّت (أو حين يبدأه المضيف).',

  // final vote (Out or Spare)
  'Final vote': 'التصويت الأخير',
  'The town is deciding about you.': 'أهل المدينة يقرّرون مصيرك.',
  'Out or spare {name}? Tap to vote, tap again to cancel': 'نُخرج {name} أم نعفو عنه؟ اضغط للتصويت، واضغط مجدّدًا للإلغاء',
  'You can’t vote on yourself.': 'لا يمكنك التصويت على نفسك.',
  'They had their say. Out only if more vote Out than Spare.': 'قال كلمته. يخرج فقط إن صوّت للإخراج أكثر من العفو.',
  Out: 'أخرِجوه',
  Spare: 'اعفُوا عنه',
  '{n}/{total} voted': 'صوّت {n}/{total}',

  // vote
  Revote: 'إعادة التصويت',
  'Vote · Day {n}': 'التصويت · اليوم {n}',
  'Only the tied players can be voted out': 'يمكن إخراج المتعادلين فقط',
  'Who goes out? Tap to vote, tap again to cancel': 'من يخرج؟ اضغط للتصويت، واضغط مجدّدًا للإلغاء',
  'Skip: nobody goes out': 'لا أحد: لا يخرج أحد',

  // defense
  'Most votes: time to defend': 'الأكثر أصواتًا: وقت الدفاع',
  'It’s a tie!': 'تعادل!',
  '{time} to defend themselves, then everyone votes Out or Spare.': '{time} للدفاع عن نفسه، ثم يصوّت الجميع بالإخراج أو العفو.',
  'Each tied player gets {time} to defend themselves, then everyone votes again.':
    'لكلّ متعادل {time} للدفاع عن نفسه، ثم يصوّت الجميع من جديد.',
  'Your turn': 'دورك',
  'Now defending': 'يدافع الآن',
  'Convince them you’re innocent!': 'أقنعهم ببراءتك!',
  'Listen. No interrupting.': 'استمعوا. بلا مقاطعة.',
  '🤐 silenced: can’t speak': '🤐 مُسكَت: لا يستطيع الكلام',
  done: 'انتهى',
  '🎤 speaking': '🎤 يتكلّم',
  next: 'التالي',
  'Then everyone votes Out or Spare on {names}: out only if more vote Out.':
    'ثم يصوّت الجميع بإخراج {names} أو العفو: يخرج فقط إن صوّت للإخراج أكثر.',
  'After the last one, everyone votes again: only {names} can be voted out.':
    'بعد آخر متحدّث، يصوّت الجميع من جديد: يمكن إخراج {names} فقط.',

  // tie
  'The votes are split': 'الأصوات منقسمة',
  'The host is deciding: revote, or nobody goes out.': 'المضيف يقرّر: إعادة التصويت، أو لا يخرج أحد.',

  // the Suicide's revenge
  'Last revenge': 'الانتقام الأخير',
  '{name} was the Suicide!': 'كان {name} الانتحاري!',
  'They’re choosing who to take down with them…': 'يختار من سيأخذه معه…',
  'You were voted out': 'صوّتوا لإخراجك',
  'Choose someone to take down with you': 'اختر من تأخذه معك',
  'If time runs out, someone is picked at random.': 'إن انتهى الوقت، يُختار أحدهم عشوائيًّا.',
  'Take {name} with me': 'خذ {name} معي',
  'Pick a player': 'اختر لاعبًا',

  // verdict
  'The verdict': 'الحكم',
  'You were voted out.': 'صوّتوا لإخراجك.',
  '{name} was voted out.': 'صوّتوا لإخراج {name}.',
  'You were spared.': 'عُفي عنك.',
  '{name} was spared.': 'عُفي عن {name}.',
  'The defense worked: nobody goes out today.': 'نجح الدفاع: لا يخرج أحد اليوم.',
  'Nobody was voted out.': 'لم يُخرَج أحد بالتصويت.',
  'You were taken down by {by}.': 'أخذك {by} معه.',
  '{name} was taken down by {by}.': 'أخذ {by} معه {name}.',
  'Picked at random: time ran out.': 'اختيار عشوائي: انتهى الوقت.',
  'Night falls when the host is ready': 'يحلّ الليل حين يكون المضيف جاهزًا',

  // game over
  'Night {n}: {name} was killed': 'الليلة {n}: قُتل {name}',
  'Day {n}: {name} was voted out': 'اليوم {n}: صوّتوا لإخراج {name}',
  'Day {n}: {by} took {name} down (random)': 'اليوم {n}: أخذ {by} معه {name} (عشوائيًّا)',
  'Day {n}: {by} took {name} down': 'اليوم {n}: أخذ {by} معه {name}',
  'Round {n}: {name} left the game': 'الجولة {n}: غادر {name} اللعبة',
  '{name} (you)': '{name} (أنت)',
  survived: 'نجا',
  'Game over': 'انتهت اللعبة',
  'The Jester wins! 🃏': 'فاز المهرّج! 🃏',
  'The Mafia wins': 'فازت المافيا',
  'The Town wins': 'فاز أهل المدينة',
  'The town voted out the Jester, exactly what they wanted. Everyone else loses.':
    'صوّت أهل المدينة لإخراج المهرّج، وهذا تمامًا ما أراده. خسر الجميع.',
  'The family took over the city.': 'سيطرت العائلة على المدينة.',
  'Every member of the family is gone.': 'رحل كلّ أفراد العائلة.',
  Winners: 'الفائزون',
  Losers: 'الخاسرون',
  'What happened': 'ما الذي حدث',
  'Play again': 'العب مجدّدًا',
  'Waiting for the host to start a new game…': 'بانتظار أن يبدأ المضيف لعبة جديدة…',

  // the red "You're dead" screen
  'The Mafia got you on night {n}.': 'نالت منك المافيا في الليلة {n}.',
  'The town voted you out on day {n}.': 'صوّت أهل المدينة لإخراجك في اليوم {n}.',
  '{name} took you down with them on day {n}.': 'أخذك {name} معه في اليوم {n}.',
  'You’re dead': 'أنت ميّت',
  'You can’t do anything for the rest of the game.': 'لا يمكنك فعل أيّ شيء حتى نهاية اللعبة.',
  'No talking, no hints, no voting.': 'لا كلام، ولا تلميحات، ولا تصويت.',
  'It’s a tie. You’re still the host:': 'تعادل. ما زلت المضيف:',
  'You’re still the host: keep the game going with the bar above.': 'ما زلت المضيف: تابع اللعبة من الشريط في الأعلى.',
};
