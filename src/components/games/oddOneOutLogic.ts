import { shuffleArray } from '@/utils/shuffle';
import { CATEGORIES } from '@/data/categories';

type Category = keyof typeof CATEGORIES;
interface QuestionTemplate { hint: string; category: Category; outside: Category[] }

// Başka bir kategoriye kayıtlı olmak, bir öğeyi sorunun anlamına göre farklı yapmaz.
const QUESTION_TEMPLATES: QuestionTemplate[] = [
  { hint: 'Hangisi hayvan değil?', category: 'animals', outside: ['instruments', 'vehicles', 'clothes'] },
  { hint: 'Hangisi araç değil?', category: 'vehicles', outside: ['instruments', 'fruits', 'bodyParts'] },
  { hint: 'Hangisi meyve değil?', category: 'fruits', outside: ['vehicles', 'instruments', 'clothes'] },
  { hint: 'Hangisi renk değil?', category: 'colors', outside: ['vehicles', 'instruments', 'school'] },
  { hint: 'Hangisi sebze değil?', category: 'vegetables', outside: ['vehicles', 'instruments', 'clothes'] },
  { hint: 'Hangisi müzik aleti değil?', category: 'instruments', outside: ['fruits', 'clothes', 'jobs'] },
  { hint: 'Hangisi hava durumu ile ilgili değil?', category: 'weather', outside: ['instruments', 'school', 'bodyParts'] },
  { hint: 'Hangisi spor aleti/topu değil?', category: 'sports', outside: ['fruits', 'instruments', 'jobs'] },
  { hint: 'Hangisi deniz canlısı değil?', category: 'seaCreatures', outside: ['instruments', 'school', 'bodyParts'] },
  { hint: 'Hangisi tatlı/yemek değil?', category: 'food', outside: ['instruments', 'colors', 'vehicles'] },
  { hint: 'Hangisi okul veya çizim eşyası değil?', category: 'school', outside: ['animals', 'weather', 'seaCreatures'] },
  { hint: 'Hangisi bitki değil?', category: 'trees', outside: ['instruments', 'bodyParts', 'colors'] },
  { hint: 'Hangisi kıyafet değil?', category: 'clothes', outside: ['fruits', 'vehicles', 'instruments'] },
  { hint: 'Hangisi gökyüzü/uzay ile ilgili değil?', category: 'sky', outside: ['vegetables', 'school', 'clothes'] },
  { hint: 'Hangisi böcek değil?', category: 'insects', outside: ['instruments', 'fruits', 'clothes'] },
  { hint: 'Hangisi kışla/soğukla ilgili değil?', category: 'cold', outside: ['instruments', 'school', 'vegetables'] },
  { hint: 'Hangisi plajla ilgili değil?', category: 'beach', outside: ['school', 'instruments', 'bodyParts'] },
  { hint: 'Hangisi meslek değil?', category: 'jobs', outside: ['fruits', 'instruments', 'weather'] },
  { hint: 'Hangisi kahvaltılık değil?', category: 'breakfast', outside: ['instruments', 'colors', 'vehicles'] },
  { hint: 'Hangisi hayali bir karakter/canlı değil?', category: 'mythical', outside: ['vehicles', 'fruits', 'school'] },
  { hint: 'Hangisi vücudumuzun bir parçası değil?', category: 'bodyParts', outside: ['sports', 'vehicles', 'instruments'] },
  { hint: 'Hangisi oyuncak değil?', category: 'toys', outside: ['weather', 'fruits', 'insects'] },
];

export interface Round { items: { id: string; emoji: string }[]; oddOne: string; hint: string }

export function generateDynamicRounds(isHardMode: boolean): Round[] {
  const categoryItemCount = isHardMode ? 5 : 3;
  return shuffleArray(QUESTION_TEMPLATES).slice(0, 15).map(template => {
    const targetEmojis = CATEGORIES[template.category].items;
    const validEmojis = shuffleArray(targetEmojis).slice(0, categoryItemCount);
    const outsideEmojis = template.outside.flatMap(key => CATEGORIES[key].items)
      .filter(emoji => !targetEmojis.includes(emoji));
    const invalidEmoji = outsideEmojis[Math.floor(Math.random() * outsideEmojis.length)];
    const items = validEmojis.map((emoji, index) => ({ id: `valid_${index}`, emoji }));
    items.push({ id: 'odd_one', emoji: invalidEmoji });

    return {
      items: shuffleArray(items),
      oddOne: 'odd_one',
      hint: template.hint
    };
  });
}
