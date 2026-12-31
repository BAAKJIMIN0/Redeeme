import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import styles from './AdminCouponIssueReportTable.module.css';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import {
  getCouponIssueReports,
  approveCouponExpiry,
  rejectCouponExpiry,
  deleteCouponIssueReport,
} from '@/api/admin';
import { groupIssueReports } from '@/utils/groupIssueReports';
import Pagination from '@/components/Pagination/Pagination';
import type { CouponIssueReport } from '@/types';
import IssueReportCard from './IssueReportCard';

const PAGE_SIZE = 20;

function AdminCouponIssueReportTable() {
  const { token } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const couponIdParam = searchParams.get('couponId');
  const couponId = couponIdParam ? Number(couponIdParam) : undefined;

  const [reports, setReports] = useState<CouponIssueReport[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    getCouponIssueReports(token, couponId).then((data) => {
      if (!cancelled) setReports(data);
    }).catch((err) => {
      console.error('쿠폰 신고 목록 로드 실패:', err);
    });
    return () => { cancelled = true; };
  }, [token, couponId, refreshKey]);

  const [prevCouponId, setPrevCouponId] = useState(couponId);
  if (couponId !== prevCouponId) {
    setPrevCouponId(couponId);
    setCurrentPage(1);
    setSelectedIds([]);
  }

  const groups = useMemo(() => groupIssueReports(reports), [reports]);
  const totalPages = Math.ceil(groups.length / PAGE_SIZE);
  const safePage = Math.min(currentPage, totalPages || 1);
  const pagedGroups = groups.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const waiting = groups.filter((g) => g.proposal && !g.alreadyExpired);
  const waitingOnPage = pagedGroups.filter((g) => g.proposal && !g.alreadyExpired);
  const selected = waitingOnPage.filter((g) => selectedIds.includes(g.couponId));
  const expired = groups.filter((g) => g.alreadyExpired && g.hasExpiryReport);

  const toggleSelect = (id: number) => {
    setSelectedIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  };

  const toggleSelectPage = () => {
    setSelectedIds(selected.length === waitingOnPage.length ? [] : waitingOnPage.map((g) => g.couponId));
  };

  const changePage = (page: number) => {
    setCurrentPage(page);
    setSelectedIds([]);
  };

  // 여러 건을 차례로 처리하고, 일부가 실패해도 나머지는 끝까지 진행한다
  const run = async (tasks: (() => Promise<unknown>)[], doneMessage: string) => {
    setBusy(true);
    let failed = 0;
    for (const task of tasks) {
      try {
        await task();
      } catch (err) {
        failed += 1;
        console.error('쿠폰 신고 처리 실패:', err);
      }
    }
    setBusy(false);
    setSelectedIds([]);
    setRefreshKey((k) => k + 1);
    if (failed > 0) alert(`${tasks.length}건 중 ${failed}건을 처리하지 못했습니다.`);
    else showToast(doneMessage);
  };

  const handleApprove = (id: number, expiredAt: string) => {
    if (!token) return;
    run([() => approveCouponExpiry(token, id, expiredAt)], '처리되었습니다');
  };

  const handleReject = (id: number) => {
    if (!token) return;
    run([() => rejectCouponExpiry(token, id)], '사용 가능한 쿠폰으로 처리했습니다');
  };

  const handleDelete = (id: number) => {
    if (!token) return;
    run([() => deleteCouponIssueReport(token, id)], '신고를 삭제했습니다');
  };

  const handleApproveSelected = () => {
    if (!token) return;
    if (!confirm(`선택한 쿠폰 ${selected.length}개를 AI가 제안한 만료일로 처리할까요?`)) return;
    run(
      selected.map((g) => () => approveCouponExpiry(token, g.couponId, g.proposal!.proposedExpiredAt!)),
      `${selected.length}건을 만료 처리했습니다`,
    );
  };

  const handleConfirmExpired = () => {
    if (!token) return;
    if (!confirm(`이미 만료된 쿠폰 ${expired.length}개의 만료 신고를 모두 확인 완료할까요?`)) return;
    run(
      expired.map((g) => () => approveCouponExpiry(token, g.couponId, g.reports[0].couponExpiredAt!)),
      `${expired.length}건을 확인 완료했습니다`,
    );
  };

  if (groups.length === 0) {
    return <p className={styles.empty}>신고가 없습니다.</p>;
  }

  return (
    <>
      <div className={styles.toolbar}>
        <strong>승인 대기 {waiting.length}건</strong>
        {waitingOnPage.length > 0 && (
          <>
            <label className={styles.selectAll}>
              <input
                type="checkbox"
                checked={selected.length === waitingOnPage.length}
                onChange={toggleSelectPage}
              />
              이 페이지 전체 선택
            </label>
            <button type="button" className={styles.approveBtn} disabled={busy || selected.length === 0} onClick={handleApproveSelected}>
              선택 만료 승인 ({selected.length})
            </button>
          </>
        )}
        {expired.length > 0 && (
          <button type="button" className={`${styles.neutralBtn} ${styles.toolbarEnd}`} disabled={busy} onClick={handleConfirmExpired}>
            이미 만료된 쿠폰 모두 확인 완료 ({expired.length})
          </button>
        )}
      </div>
      <ul className={styles.cards}>
        {pagedGroups.map((group) => (
          <IssueReportCard
            key={`${group.couponId}-${group.proposal?.id ?? 0}`}
            group={group}
            selected={selectedIds.includes(group.couponId)}
            busy={busy}
            onSelect={toggleSelect}
            onApprove={handleApprove}
            onReject={handleReject}
            onDelete={handleDelete}
          />
        ))}
      </ul>
      <Pagination currentPage={safePage} totalPages={totalPages} onPageChange={changePage} />
    </>
  );
}

export default AdminCouponIssueReportTable;
