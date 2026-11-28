// The Arabic dictionary: English UI text → Arabic. Split by screen so it's easy to find things.
//
// Word list, so every screen says it the same way:
//   Mafia مافيا (the family: عائلة المافيا) · Godfather زعيم المافيا · Blackmailer المبتزّ · Healer الطبيب
//   Inspector المحقّق · Switcher المبدِّل · Suicide الانتحاري · Jester المهرّج · Civilian مواطن
//   Town أهل المدينة · Host المضيف · Room الغرفة · Lobby غرفة الانتظار · Room code رمز الغرفة · Player لاعب
//   Night الليلة / الليل · Day النهار / اليوم · Morning الصباح · Vote التصويت / صوّت
//   Skip (a vote) لا أحد · Revote إعادة التصويت · Out أخرِجوه · Spare اعفُوا عنه · Defense الدفاع
//   Verdict الحكم · Lock in تثبيت · Silenced مُسكَت · Template قالب · Game over انتهت اللعبة
//   Kick طرد · Ring phone رنّ هاتفه · Spectate مشاهدة · Investigate تحقيق · Pause إيقاف مؤقت
// "You" is the plain masculine singular (اختر، صوّت), the usual default for app text.
import type { Role, RoleInfo } from '../../shared/types';
import { AR_COMMON } from './ar-common';
import { AR_DAY } from './ar-day';
import { AR_NIGHT } from './ar-night';
import { AR_ROOM } from './ar-room';

export const AR: Record<string, string> = { ...AR_COMMON, ...AR_DAY, ...AR_NIGHT, ...AR_ROOM };

export const AR_ROLES: Record<Role, Pick<RoleInfo, 'name' | 'tagline' | 'ability'>> = {
  mafia: {
    name: 'مافيا',
    tagline: 'العائلة تأخذ حقّها دائمًا.',
    ability: 'كلّ ليلة، صوّت مع عائلتك على من يموت. ترى من يختار شركاؤك. التعادل تحسمه الروليت.',
  },
  godfather: {
    name: 'زعيم المافيا',
    tagline: 'لا أحد يلمسني.',
    ability: 'تصوّت مع المافيا كلّ ليلة. وحين يحقّق المحقّق معك، تظهر بريئًا.',
  },
  healer: {
    name: 'الطبيب',
    tagline: 'ليس وأنا هنا.',
    ability: 'كلّ ليلة، احمِ لاعبًا واحدًا من المافيا. يمكنك أن تحمي نفسك في أيّ عدد من الليالي.',
  },
  inspector: {
    name: 'المحقّق',
    tagline: 'الحقيقة تترك بصمات.',
    ability: 'كلّ ليلة، حقّق مع لاعب واحد واعرف فورًا إن كان من المافيا. زعيم المافيا يخدعك.',
  },
  blackmailer: {
    name: 'المبتزّ',
    tagline: 'ولا كلمة. لأيّ أحد.',
    ability: 'تصوّت مع المافيا كلّ ليلة. ثم تستيقظ مرّة أخرى وتُسكت لاعبًا واحدًا: لا يستطيع أن ينطق بكلمة في اليوم التالي.',
  },
  jester: {
    name: 'المهرّج',
    tagline: 'اشنقوني. أتحدّاكم.',
    ability: 'لست مع أيّ فريق. اجعل أهل المدينة يصوّتون لإخراجك فتفوز وحدك، وتنتهي اللعبة.',
  },
  switcher: {
    name: 'المبدِّل',
    tagline: 'الآن تراني…',
    ability:
      'كلّ ليلة، بدّل بين لاعبَين. كلّ ما يُوجَّه إلى أحدهما يصيب الآخر: القتل والحماية والتحقيق والإسكات. لتلك الليلة فقط.',
  },
  suicide: {
    name: 'الانتحاري',
    tagline: 'إن سقطتُ، فستسقط معي.',
    ability: 'إن صوّت أهل المدينة لإخراجك، تختار لاعبًا واحدًا يخرج معك.',
  },
  civilian: {
    name: 'مواطن',
    tagline: 'أحاول النجاة فقط.',
    ability: 'لا قدرة خاصّة. اقرأ الوجوه، واكتشف المافيا، وصوّت لإخراجهم في النهار.',
  },
};

/** Messages with a name or number in them: [English pattern, Arabic with $1, $2…]. */
export const AR_PATTERNS: [RegExp, string][] = [
  [/^Ringing (.+)’s phone…$/, 'جارٍ رنين هاتف $1…'],
  [/^(.+)’s phone isn’t connected right now\.$/, 'هاتف $1 غير متّصل الآن.'],
  [/^Someone is already called (.+)\.$/, 'يوجد لاعب اسمه $1 بالفعل.'],
  [/^Too many roles for (\d+) players\.$/, 'أدوار كثيرة جدًّا لـ $1 لاعبين.'],
  [/^The name must be 1 to (\d+) characters\.$/, 'يجب أن يكون الاسم من 1 إلى $1 حرفًا.'],
  [/^The library is full \((\d+) templates\)\. Delete one first\.$/, 'المكتبة ممتلئة ($1 قالبًا). احذف واحدًا أوّلًا.'],
];
