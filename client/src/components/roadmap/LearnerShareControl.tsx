import { useEffect, useState } from 'react';
import {
  getMyMembership,
  joinSharedRoadmap,
  removeRoadmapMember,
  type Membership,
} from '../../services/roadmapReportService';
import type { CustomRoadmapConfig } from '../../services/stageRoadmapService';
import { Badge, Button, Modal, useToast } from '../ui';

interface LearnerShareControlProps {
  /** An imported roadmap with a short code. Give the component key={plan.id}. */
  plan: CustomRoadmapConfig;
  userId: string;
}

/** Lets a learner start or stop sending this roadmap's progress to its author. */
export function LearnerShareControl({ plan, userId }: LearnerShareControlProps) {
  const { toast } = useToast();
  const [status, setStatus] = useState<Membership['status'] | 'loading'>('loading');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const code = plan.sharedCode;

  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    void getMyMembership(code, userId).then((membership) => {
      if (!cancelled) setStatus(membership.status);
    });
    return () => {
      cancelled = true;
    };
  }, [code, userId]);

  if (!code || status === 'loading' || status === 'unavailable') return null;

  const join = async () => {
    setBusy(true);
    const result = await joinSharedRoadmap(userId, plan);
    setBusy(false);
    setConfirmOpen(false);
    if (result === 'saved') {
      setStatus('member');
      return;
    }
    toast({
      title:
        result === 'own'
          ? 'Đây là lộ trình của chính bạn'
          : result === 'unknown-code'
            ? 'Gia sư đã ngừng chia sẻ lộ trình này'
            : 'Chưa gửi được, thử lại sau',
      tone: 'warning',
    });
  };

  const leave = async () => {
    setBusy(true);
    const left = await removeRoadmapMember(code, userId);
    setBusy(false);
    if (left) setStatus('none');
    else toast({ title: 'Chưa ngừng được, thử lại sau', tone: 'warning' });
  };

  if (status === 'member') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="success">Đang gửi tiến độ</Badge>
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void leave()}>
          Ngừng gửi
        </Button>
      </div>
    );
  }

  return (
    <>
      <Button type="button" variant="secondary" size="sm" onClick={() => setConfirmOpen(true)}>
        Gửi tiến độ cho gia sư
      </Button>
      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        size="sm"
        title="Gửi tiến độ cho gia sư?"
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setConfirmOpen(false)}>
              Hủy
            </Button>
            <Button type="button" variant="primary" disabled={busy} onClick={() => void join()}>
              Đồng ý
            </Button>
          </>
        }
      >
        <p className="text-sm text-fg">Người chia sẻ lộ trình này sẽ thấy:</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
          <li>Tên hiển thị của bạn</li>
          <li>Màn đã học, số sao, số phút, ngày hoàn thành, điểm kiểm tra màn</li>
          <li>Điểm và câu sai của bài tự soạn trong lộ trình này</li>
        </ul>
      </Modal>
    </>
  );
}
