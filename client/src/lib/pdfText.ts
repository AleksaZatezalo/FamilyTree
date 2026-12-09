/** Characters of the 0x80-0x9F block that WinAnsi (the encoding of the built-in PDF fonts) has. */
const WIN_ANSI_EXTRAS = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');

const LATIN: Record<string, string> = {
  Đ: 'Dj',
  đ: 'dj',
  Ł: 'L',
  ł: 'l',
  ı: 'i',
  İ: 'I',
  Ħ: 'H',
  ħ: 'h',
  ẞ: 'SS',
  Ə: 'E',
  ə: 'e',
  Ŋ: 'N',
  ŋ: 'n',
  Ŧ: 'T',
  ŧ: 't',
};

/** Serbian / Russian / Ukrainian / Bulgarian letters in a Latin form the PDF font can draw. */
const CYRILLIC: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  ђ: 'dj',
  е: 'e',
  ё: 'e',
  є: 'je',
  ж: 'ž',
  з: 'z',
  и: 'i',
  і: 'i',
  ї: 'ji',
  й: 'j',
  ј: 'j',
  к: 'k',
  л: 'l',
  љ: 'lj',
  м: 'm',
  н: 'n',
  њ: 'nj',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  ћ: 'c',
  у: 'u',
  ф: 'f',
  х: 'h',
  ц: 'c',
  ч: 'c',
  џ: 'dz',
  ш: 'š',
  щ: 'šc',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'ju',
  я: 'ja',
  ґ: 'g',
  ѓ: 'g',
  ќ: 'k',
  ѕ: 'dz',
};

const isDrawable = (character: string) => {
  const code = character.codePointAt(0)!;
  if (code >= 0x20 && code <= 0x7e) return true;
  if (code >= 0xa0 && code <= 0xff) return true;
  return WIN_ANSI_EXTRAS.has(character);
};

function transliterate(character: string): string {
  const direct = LATIN[character];
  if (direct !== undefined) return direct;

  const lower = character.toLowerCase();
  const cyrillic = CYRILLIC[lower];
  if (cyrillic !== undefined) {
    return character === lower ? cyrillic : cyrillic.charAt(0).toUpperCase() + cyrillic.slice(1);
  }

  const stripped = character.normalize('NFD').replace(/\p{M}+/gu, '');
  return stripped !== '' && Array.from(stripped).every(isDrawable) ? stripped : '?';
}

/**
 * The built-in PDF fonts only know WinAnsi characters. Everything else is replaced by a Latin
 * look-alike ("Đorđe" → "Djordje", "Милош" → "Milos"), or by "?" when there is none.
 */
export function toPdfText(text: string): string {
  let result = '';
  for (const character of text.normalize('NFC')) {
    result += isDrawable(character)
      ? character
      : /\s/u.test(character)
        ? ' '
        : transliterate(character);
  }
  return result;
}
