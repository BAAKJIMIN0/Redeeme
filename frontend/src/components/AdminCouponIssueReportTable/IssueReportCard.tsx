import { useState } from 'react';
import styles from './AdminCouponIssueReportTable.module.css';
import SourceBadge from '@/components/SourceBadge/SourceBadge';
import { formatRelativeTime } from '@/utils/formatRelativeTime';
import type { IssueReportGroup } from '@/utils/groupIssueReports';
import { ISSUE_REASON_LABELS } from '@/utils/issueReasons';
import { kstDate } from '@/utils/kstDate';

interface Props {
  group: IssueReportGroup;
  selected: boolean;
  busy: boolean;
  onSelect: (couponId: number) => void;
  onApprove: (couponId: number, expiredAt: string) => void;
  onReject: (couponId: number) => void;
  onDelete: (reportId: number) => void;
}

function IssueReportCard({ group, selected, busy, onSelect, onApprove, onReject, onDelete }: Props) {
  const { couponId, reports, proposal, hasExpiryReport, alreadyExpired } = group;
  const { korName, server, couponCode, couponExpiredAt } = reports[0];
  const yesterday = kstDate(1);
  const [expiredAt, setExpiredAt] = useState(proposal?.proposedExpiredAt ?? yesterday);
  const userCount = reports.filter((r) => r.source === 'USER').length;

  return (
    <li className={styles.card}>
      <div className={styles.cardHeader}>
        {proposal && !alreadyExpired && (
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onSelect(couponId)}
            aria-label={`${couponCode} 선택`}
          />
        )}
        <span className={styles.game}>{korName}</span>
        {server && <span className={styles.meta}>{server}</span>}
        <span className={styles.code}>{couponCode}</span>
        {userCount > 0 && <span className={styles.meta}>사용자 신고 {userCount}건</span>}
        <span className={styles.currentExpiry}>
          현재 만료일: {couponExpiredAt ?? '없음'}{alreadyExpired && ' (이미 만료)'}
        </span>
      </div>

      <ul className={styles.reports}>
        {reports.map((report) => (
          <li key={report.id} className={styles.report}>
            <div className={styles.reportBody}>
              <div>
                <SourceBadge source={report.source} />
                {ISSUE_REASON_LABELS[report.reason]}
                <span className={styles.meta}> · {formatRelativeTime(report.createdAt)}</span>
              </div>
              {report.detail && <div className={styles.detail}>{report.detail}</div>}
              {report.sourceUrl && (
                /^https?:\/\/\S+$/.test(report.sourceUrl) ? (
                  <a className={styles.sourceLink} href={report.sourceUrl} target="_blank" rel="noopener noreferrer">
                    {report.sourceUrl}
                  </a>
                ) : (
                  <span className={styles.meta}>{report.sourceUrl}</span>
                )
              )}
            </div>
            {!report.expiryRelated && (
              <button type="button" className={styles.deleteBtn} disabled={busy} onClick={() => onDelete(report.id)}>
                삭제
              </button>
            )}
          </li>
        ))}
      </ul>

      {hasExpiryReport && (
        <div className={styles.actions}>
          {alreadyExpired && couponExpiredAt ? (
            <button type="button" className={styles.neutralBtn} disabled={busy} onClick={() => onApprove(couponId, couponExpiredAt)}>
              확인 완료
            </button>
          ) : (
            <>
              <label className={styles.dateLabel}>
                만료일
                <input type="date" value={expiredAt} max={yesterday} onChange={(e) => setExpiredAt(e.target.value)} />
              </label>
              <button
                type="button"
                className={styles.approveBtn}
                disabled={busy || !expiredAt || expiredAt > yesterday}
                onClick={() => onApprove(couponId, expiredAt)}
              >
                만료 승인
              </button>
              <button type="button" className={styles.neutralBtn} disabled={busy} onClick={() => onReject(couponId)}>
                아직 사용 가능
              </button>
            </>
          )}
        </div>
      )}
    </li>
  );
}

export default IssueReportCard;
