import type { CmsSnapshot } from '../services/adminCmsService';
import { getLiveUnitsForLevel } from '../services/curriculumStore';
import type { JLPTLevel } from '../types/quiz';
import type { VocabularyItem } from '../types/vocabulary';
import type { UnitMeta } from './unitData';
import { getVocabTextbooksForLevel, type VocabTextbookSpec } from './vocabTextbookMeta';

export {
  buildVocabToolQuery,
  findVocabTextbook,
  getDefaultVocabTextbook,
  getPreferredVocabLevel,
  getPreferredVocabTextbookId,
  getVocabTextbooksForLevel,
  parseVocabLevelParam,
  resolveActiveVocabTextbook,
  savePreferredVocabLevel,
  savePreferredVocabTextbookId,
  VOCAB_TEXTBOOK_PREFERENCES_KEY,
  VOCAB_TEXTBOOK_SYNC_EVENT,
  VOCAB_TEXTBOOKS,
  type VocabTextbookSpec,
} from './vocabTextbookMeta';

export function getUnitsForVocabTextbook(
  snapshot: CmsSnapshot,
  level: JLPTLevel,
  book: VocabTextbookSpec,
): UnitMeta[] {
  const allLevelUnits = getLiveUnitsForLevel(snapshot, level);
  const allBooksOfLevel = getVocabTextbooksForLevel(level);

  return allLevelUnits.filter((unit) => {
    if (unit.textbookId) return unit.textbookId === book.id;
    const lowerName = unit.name.toLowerCase();
    // If a unit title explicitly mentions another textbook in this level, bind strictly to that textbook
    const matchedByKeyword = allBooksOfLevel.find((candidate) =>
      candidate.matchKeywords.some((kw) => lowerName.includes(kw)),
    );
    if (matchedByKeyword) {
      return matchedByKeyword.id === book.id;
    }
    return book.unitIds.includes(unit.id);
  });
}

export function getWordsForVocabTextbook(
  snapshot: CmsSnapshot,
  level: JLPTLevel,
  book: VocabTextbookSpec,
): VocabularyItem[] {
  const bookUnits = getUnitsForVocabTextbook(snapshot, level, book);
  if (bookUnits.length === 0) return [];
  const unitDbIds = new Set(bookUnits.map((unit) => unit.dbUnitId).filter(Boolean));
  const unitNumbers = new Set(bookUnits.map((unit) => unit.id));
  const unambiguousUnitNumbers = new Set(
    Array.from(unitNumbers).filter(
      (unitNumber) =>
        snapshot.units.filter((unit) => unit.level === level && unit.unitNumber === unitNumber).length === 1,
    ),
  );
  return snapshot.vocabularies
    .filter(
      (word) =>
        word.level === level &&
        (word.dbUnitId
          ? unitDbIds.has(word.dbUnitId)
          : unambiguousUnitNumbers.has(word.unitId)),
    )
    .map((word) => ({
      id: word.id,
      unitId: word.unitId,
      level: word.level,
      wordNumber: word.wordNumber,
      kanji: word.kanji,
      hiragana: word.hiragana,
      hanViet: word.hanViet,
      meaning: word.meaning,
      wordType: word.wordType,
      exampleSentence: word.exampleSentence,
      exampleMeaning: word.exampleMeaning,
      notes: word.notes,
      tags: word.tags,
      semanticRoles: word.semanticRoles,
    }));
}
