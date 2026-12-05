import { useEffect, useState } from 'react';
import {
  listRoadmapMembers,
  removeRoadmapMember,
  type RoadmapMember,
} from '../../services/roadmapReportService';
import { findOwnShareCode, formatShortShareCode } from '../../services/sharedRoadmapService';
import { Badge, Button, Modal, Notice, useToast } from '../ui';

interface RoadmapMembersModalProps {
  planId: string;
  planName: string;
  userId: string;
  onClose: () => void;
}

type View =
  | { status: 'loading' | 'unshared' | 'error' }
  | { status: 'ready'; code: string; members: RoadmapMember[] };

const stageLabel = (key: string): string =>
  key.startsWith('kana-') ? `Kana ${key.slice(6)}` : `Màn ${key.slice(1)}`;

const stageOrder = (key: string): number =>
  key.startsWith('kana-') ? Number(key.slice(6)) : 1000 + Number(key.slice(1));

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('vi-VN');
}

/** Questions missed on the latest try, counted by how many learners missed them. */
function mostMissed(members: RoadmapMember[]): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const member of members) {
    const missed = new Set(Object.values(member.report.lessons).flatMap((lesson) => lesson.wrong));
    for (const question of missed) counts.set(question, (counts.get(question) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5);
}

async function loadMembers(planId: string, userId: string): Promise<View> {
  const own = await findOwnShareCode(planId, userId);
  if (own.status === 'error') return { status: 'error' };
  if (!own.code) return { status: 'unshared' };
  const members = await listRoadmapMembers(own.code);
  return members ? { status: 'ready', code: own.code, members } : { status: 'error' };
}

/** What the learners of one shared roadmap chose to send. Mount it only while open. */
export function RoadmapMembersModal({ planId, planName, userId, onClose }: RoadmapMembersModalProps) {
  const { toast } = useToast();
  const [view, setView] = useState<View>({ status: 'loading' });
  const [reload, setReload] = useState(0);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadMembers(planId, userId).then((next) => {
      if (!cancelled) setView(next);
    });
    return () => {
      cancelled = true;
    };
  }, [planId, userId, reload]);

  const remove = async (code: string, member: RoadmapMember) => {
    if (confirmRemove !== member.userId) {
      setConfirmRemove(member.userId);
      return;
    }
    setConfirmRemove(null);
    if (await removeRoadmapMember(code, member.userId)) setReload((n) => n + 1);
    else toast({ title: 'Chưa xóa được, thử lại sau', tone: 'warning' });
  };

  const missed = view.status === 'ready' ? mostMissed(view.members) : [];

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Học viên: ${planName}`}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={() => setReload((n) => n + 1)}>
            Tải lại
          </Button>
          <Button type="button" variant="primary" onClick={onClose}>
            Đóng
          </Button>
        </>
      }
    >
      {view.status === 'loading' ? (
        <p className="text-sm text-muted">Đang tải...</p>
      ) : view.status === 'unshared' ? (
        <p className="text-sm text-muted">Lộ trình này chưa có mã chia sẻ.</p>
      ) : view.status === 'error' ? (
        <Notice tone="warning">
          <span className="text-sm">Không tải được, thử lại sau</span>
        </Notice>
      ) : view.status === 'ready' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="primary" className="tabular">
              {formatShortShareCode(view.code)}
            </Badge>
            <Badge tone="neutral">{view.members.length} học viên</Badge>
          </div>

          {view.members.length === 0 && <p className="text-sm text-muted">Chưa có học viên.</p>}

          {missed.length > 0 && (
            <section className="space-y-1.5 rounded-xl border border-line bg-surface-2/55 p-3">
              <h3 className="text-sm font-bold text-fg">Câu sai nhiều</h3>
              <ul className="space-y-1">
                {missed.map(([question, learners]) => (
                  <li key={question} className="flex justify-between gap-3 text-sm">
                    <span className="min-w-0 break-words text-fg">{question}</span>
                    <span className="shrink-0 text-muted tabular">{learners} học viên</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {view.members.map((member) => {
            const stages = Object.entries(member.report.stages).sort(
              (a, b) => stageOrder(a[0]) - stageOrder(b[0]),
            );
            const done = stages.filter(([key]) => !key.startsWith('kana-')).length;
            const lessons = Object.entries(member.report.lessons).sort((a, b) => b[1].at - a[1].at);
            return (
              <details key={member.userId} className="rounded-xl border border-line bg-surface p-3">
                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 break-words text-sm font-bold text-fg">{member.name}</span>
                  <span className="text-xs text-muted tabular">
                    {done}/{member.report.total} màn · {formatDate(member.updatedAt)}
                  </span>
                </summary>
                <div className="mt-2 space-y-3 text-sm">
                  {stages.length > 0 && (
                    <ul className="space-y-1">
                      {stages.map(([key, stage]) => (
                        <li key={key} className="flex flex-wrap justify-between gap-2">
                          <span className="text-fg">
                            {stageLabel(key)} <span aria-label={`${stage.stars} sao`}>{'★'.repeat(stage.stars)}</span>
                          </span>
                          <span className="text-xs text-muted tabular">
                            {stage.test ? `Kiểm tra ${stage.test[0]}/${stage.test[1]} · ` : ''}
                            {stage.minutes} phút · {formatDate(stage.date)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {lessons.map(([id, lesson]) => (
                    <div key={id} className="space-y-1 border-t border-line pt-2">
                      <div className="flex flex-wrap justify-between gap-2">
                        <span className="min-w-0 break-words font-semibold text-fg">{lesson.title}</span>
                        <span className="text-xs text-muted tabular">
                          {lesson.correct}/{lesson.total} · cao nhất {lesson.best} · {lesson.tries} lượt
                        </span>
                      </div>
                      {lesson.wrong.length > 0 && (
                        <ul className="list-disc pl-5 text-xs text-muted">
                          {lesson.wrong.map((question, index) => (
                            <li key={`${index}-${question}`} className="break-words">
                              {question}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                  <div className="flex justify-end">
                    <Button type="button" variant="ghost" size="sm" onClick={() => void remove(view.code, member)}>
                      {confirmRemove === member.userId ? 'Xác nhận xóa' : 'Xóa học viên'}
                    </Button>
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      ) : null}
    </Modal>
  );
}
