import { Button, Chip, Stack, Typography } from '@mui/material';
import { useState } from 'react';
import Request from 'src/models/owns/request';
import api, { getErrorMessage } from 'src/utils/api';
import Repairs from './Repairs';

export type ReviewProfile = {
  duty: 'ORIGIN' | 'FOREMAN' | 'DEPUTY' | 'ENGINEERING' | 'STANDARD';
  teamId: number;
  teamName: string;
};

export function isCurrentReviewer(r: Request, profile?: ReviewProfile) {
  if (!r?.reviewTeamId || r.cancelled || r.workOrder || r.engineeringSignedAt)
    return false;
  return r.workshopSignedAt
    ? profile?.duty === 'ENGINEERING'
    : profile?.teamId === r.reviewTeamId &&
        ['FOREMAN', 'DEPUTY'].includes(profile?.duty);
}

export function reviewStatus(r: Request) {
  if (r.engineeringSignedAt) return 'Phòng Kỹ thuật đã duyệt';
  if (r.workshopSignedAt) return 'Chờ Phòng Kỹ thuật';
  return 'Chờ xưởng duyệt';
}

export function Review({
  request: r,
  profile,
  onSigned
}: {
  request: Request;
  profile?: ReviewProfile;
  onSigned: (r: Request) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const first = !r.workshopSignedAt;
  const canSign = isCurrentReviewer(r, profile);
  const sign = async () => {
    setBusy(true);
    setError('');
    try {
      const stage = first ? 'workshop' : 'engineering';
      onSigned(await api.patch<Request>(`requests/${r.id}/sign/${stage}`, {}));
    } catch (err) {
      setError(getErrorMessage(err, 'Không thể duyệt. Hãy tải lại phiếu.'));
    } finally {
      setBusy(false);
    }
  };
  const date = (s: string) =>
    new Date(s).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
  return (
    <Stack
      spacing={1.5}
      sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 2 }}
    >
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        flexWrap="wrap"
      >
        <Typography variant="h5">{r.reviewTeamName}</Typography>
        <Chip
          size="small"
          color={r.engineeringSignedAt ? 'success' : 'info'}
          label={reviewStatus(r)}
        />
      </Stack>
      <Typography fontWeight={600}>1. Quản đốc hoặc phó quản đốc</Typography>
      <Typography variant="body2">
        {r.workshopSignedAt
          ? r.workshopSignedBy + ' · ' + date(r.workshopSignedAt)
          : 'Chờ duyệt'}
      </Typography>
      <Typography fontWeight={600}>2. Phòng Kỹ thuật</Typography>
      <Typography variant="body2">
        {r.engineeringSignedAt
          ? r.engineeringSignedBy + ' · ' + date(r.engineeringSignedAt)
          : first
          ? 'Chưa chuyển đến'
          : 'Chờ duyệt'}
      </Typography>
      {error && <Typography color="error">{error}</Typography>}
      {r.engineeringSignedAt && !r.workOrder && <Repairs requestId={r.id} />}
      {canSign && (
        <Button variant="contained" disabled={busy} onClick={sign}>
          {busy
            ? 'Đang duyệt…'
            : first
            ? 'Duyệt và chuyển Phòng Kỹ thuật'
            : 'Duyệt cấp Phòng Kỹ thuật'}
        </Button>
      )}
    </Stack>
  );
}
