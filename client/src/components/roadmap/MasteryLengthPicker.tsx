import React, { useState } from 'react';
import { Play, Trophy } from 'lucide-react';
import {
  getPaceWorkload,
  type DailyMinutesTarget,
} from '../../services/stageRoadmapService';
import { Button, Card, Chip } from '../ui';

interface MasteryLengthPickerProps {
  stageNumber: number;
  /** Number of questions available for this stage */
  poolSize: number;
  dailyMinutesTarget?: DailyMinutesTarget;
  isJumpMode: boolean;
  onStart: (count: number) => void;
}

/** Lets the learner choose the question count before the "Chốt Màn" test, defaulting to their daily pace. */
export const MasteryLengthPicker: React.FC<MasteryLengthPickerProps> = ({
  stageNumber,
  poolSize,
  dailyMinutesTarget,
  isJumpMode,
  onStart,
}) => {
  const paceWorkload = getPaceWorkload(dailyMinutesTarget);
  const options = paceWorkload.masteryOptions.filter((n) => n <= poolSize);
  const recommended = Math.min(paceWorkload.masteryDefault, poolSize);
  const defaultCount = options.includes(recommended)
    ? recommended
    : (options[options.length - 1] ?? poolSize);
  const [count, setCount] = useState<number>(defaultCount);

  return (
    <Card padding="lg" className="mx-auto max-w-md space-y-5 text-center">
      <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-sakura-soft text-sakura">
        <Trophy className="size-6" aria-hidden />
      </span>
      <div className="space-y-1">
        <h1 className="text-xl font-bold text-fg">
          {isJumpMode ? `Thi nhảy cóc Màn ${stageNumber}` : `Chốt Màn ${stageNumber}`}
        </h1>
        <p className="text-sm text-muted">
          Trộn từ vựng, chữ Hán và ngữ pháp của Màn. Câu sai sẽ được hỏi lại cho tới khi đúng hết.
        </p>
      </div>

      {options.length > 1 ? (
        <div className="space-y-2">
          <p className="text-sm font-medium text-fg">
            Chọn số câu{' '}
            <span className="font-normal text-muted">
              (gợi ý {paceWorkload.minutes}p/ngày: {defaultCount} câu)
            </span>
          </p>
          <div className="flex justify-center gap-2" role="group" aria-label="Số câu hỏi">
            {options.map((n) => (
              <Chip key={n} selected={count === n} onClick={() => setCount(n)}>
                {n} câu
              </Chip>
            ))}
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted">Màn này có {Math.min(poolSize, count)} câu hỏi.</p>
      )}

      <Button
        variant="primary"
        size="lg"
        fullWidth
        leftIcon={<Play className="size-4" aria-hidden />}
        onClick={() => onStart(Math.min(count, poolSize))}
      >
        Bắt đầu
      </Button>
    </Card>
  );
};
