import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  MenuItem,
  Stack,
  TextField,
  Typography
} from '@mui/material';
import api, { getErrorMessage } from 'src/utils/api';

const stages = {
  DISPATCH: 'Chờ giao việc',
  ASSIGNED: 'Đã giao việc',
  ACTIVE: 'Đang thực hiện',
  INSPECTION: 'Chờ nghiệm thu',
  DONE: 'Đã nghiệm thu'
};
const actions = {
  ASSIGN: 'Giao việc',
  START: 'Bắt đầu',
  REPORT: 'Cập nhật tiến độ',
  SUBMIT: 'Gửi nghiệm thu',
  ACCEPT: 'Nghiệm thu đạt',
  REWORK: 'Yêu cầu làm lại'
};
type Ticket = {
  id: number;
  custom_id: string;
  title: string;
  description: string;
  asset_code: string;
  asset_name: string;
  author: string;
  created_at: string;
  workshop_signed_at: string;
  workshop_signed_by: string;
  engineering_signed_at: string;
  engineering_signed_by: string;
  stage: keyof typeof stages;
  actions: (keyof typeof actions)[];
  review_team_name: string;
  executor?: string;
  instructions?: string;
  deadline?: string;
  revision: number;
};
type Queue = { tickets: Ticket[]; teams: { id: number; name: string }[] };
type Detail = {
  ticket: Ticket;
  events: {
    revision: number;
    actor: string;
    recorded_at: string;
    action: keyof typeof actions;
    note: string;
  }[];
};
const date = (value: string) =>
  new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const endpoint = 'vicem/repairs';

export default function Repairs({ requestId }: { requestId?: number }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [queue, setQueue] = useState<Queue>({ tickets: [], teams: [] });
  const [detail, setDetail] = useState<Detail>();
  const [team, setTeam] = useState('');
  const [deadline, setDeadline] = useState('');
  const [note, setNote] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const ticket = detail?.ticket;
  const assign = ticket?.actions.includes('ASSIGN');
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(getErrorMessage(e, 'Không thể xử lý phiếu. Hãy tải lại.'));
    } finally {
      setBusy(false);
    }
  };
  const load = (id?: number) =>
    run(async () => {
      setOpen(true);
      setDetail(undefined);
      setNote('');
      setTeam('');
      setDeadline('');
      setQueue(await api.get<Queue>(endpoint));
      if (id) setDetail(await api.get<Detail>(endpoint + '/' + id));
    });
  const save = (action: keyof typeof actions) =>
    run(async () => {
      const result = await api.post<Detail>(endpoint + '/' + ticket.id, {
        revision: ticket.revision,
        action,
        note: note.trim(),
        ...(assign ? { teamId: Number(team), deadline } : {})
      });
      setDetail(result);
      setNote('');
    });
  const visible = queue.tickets.filter(
    (t) =>
      (!filter ||
        (filter === 'mine' ? t.actions.length > 0 : t.stage === filter)) &&
      [
        t.custom_id,
        t.title,
        t.review_team_name,
        t.executor,
        t.asset_code,
        t.asset_name
      ]
        .join(' ')
        .toLowerCase()
        .includes(search.toLowerCase().trim())
  );
  return (
    <>
      <Button variant="outlined" onClick={() => load(requestId)}>
        {requestId ? 'Mở phiếu sửa chữa VICEM' : 'Sửa chữa VICEM'}
      </Button>
      <Dialog
        open={open}
        fullWidth
        maxWidth="md"
        onClose={() => !busy && setOpen(false)}
      >
        <DialogTitle>
          <Stack direction="row" alignItems="center" spacing={1}>
            <Box flexGrow={1}>Sửa chữa VICEM</Box>
            {ticket && (
              <Button disabled={busy} onClick={() => load()}>
                Danh sách
              </Button>
            )}
            <Button disabled={busy} onClick={() => load(ticket?.id)}>
              Tải lại
            </Button>
            <Button disabled={busy} onClick={() => setOpen(false)}>
              Đóng
            </Button>
          </Stack>
        </DialogTitle>
        <DialogContent dividers>
          {error && <Alert severity="error">{error}</Alert>}
          {busy && <Typography>Đang xử lý…</Typography>}
          {!ticket && !busy && (
            <Stack spacing={2}>
              <Typography>Danh sách phiếu đã duyệt đủ hai cấp</Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <TextField
                  fullWidth
                  size="small"
                  label="Tìm mã phiếu, thiết bị, xưởng"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <TextField
                  select
                  size="small"
                  sx={{ minWidth: 200 }}
                  value={filter || 'all'}
                  onChange={(e) =>
                    setFilter(e.target.value === 'all' ? '' : e.target.value)
                  }
                >
                  <MenuItem value="all">Tất cả trạng thái</MenuItem>
                  <MenuItem value="mine">Cần tôi xử lý</MenuItem>
                  {Object.entries(stages).map(([key, label]) => (
                    <MenuItem value={key} key={key}>
                      {label}
                    </MenuItem>
                  ))}
                </TextField>
              </Stack>
              {!visible.length && (
                <Typography>Không có phiếu phù hợp.</Typography>
              )}
              {visible.map((t) => (
                <Stack
                  key={t.id}
                  direction={{ xs: 'column', sm: 'row' }}
                  spacing={1}
                  alignItems="center"
                  sx={{ borderTop: 1, borderColor: 'divider', pt: 1 }}
                >
                  <Box flexGrow={1}>
                    <Typography fontWeight={600}>
                      {t.custom_id} · {t.title}
                    </Typography>
                    <Typography variant="body2">
                      {t.review_team_name} → {t.executor || 'Chưa giao'}{' '}
                      {t.deadline &&
                        ' · Hạn ' + t.deadline.split('-').reverse().join('/')}
                    </Typography>
                  </Box>
                  <Chip
                    label={stages[t.stage]}
                    size="small"
                    color={
                      t.stage === 'DONE'
                        ? 'success'
                        : t.actions.length
                        ? 'warning'
                        : 'default'
                    }
                  />
                  <Button onClick={() => load(t.id)}>
                    {t.actions.length ? 'Xử lý' : 'Xem'}
                  </Button>
                </Stack>
              ))}
            </Stack>
          )}
          {ticket && (
            <Stack spacing={1.5} sx={{ overflowWrap: 'anywhere' }}>
              <Typography variant="h4">
                {ticket.custom_id} · {ticket.title}
              </Typography>
              <Typography color="primary" fontWeight={600}>
                {stages[ticket.stage]} · {ticket.review_team_name}
              </Typography>
              {ticket.asset_name && (
                <Typography>
                  {ticket.asset_code} · {ticket.asset_name}
                </Typography>
              )}
              <Typography whiteSpace="pre-wrap">
                {ticket.description}
              </Typography>
              {ticket.executor && (
                <Alert severity={ticket.stage === 'DONE' ? 'success' : 'info'}>
                  {ticket.executor} · Hạn hoàn thành{' '}
                  {ticket.deadline.split('-').reverse().join('/')}
                  <Typography>{ticket.instructions}</Typography>
                </Alert>
              )}
              <Divider />
              <Typography variant="h5">Lịch sử xử lý</Typography>
              <Typography>
                Lập phiếu · {ticket.author} · {date(ticket.created_at)}
              </Typography>
              <Typography>
                Xưởng duyệt · {ticket.workshop_signed_by} ·{' '}
                {date(ticket.workshop_signed_at)}
              </Typography>
              <Typography>
                Phòng Kỹ thuật duyệt · {ticket.engineering_signed_by} ·{' '}
                {date(ticket.engineering_signed_at)}
              </Typography>
              {detail.events.map((ev) => (
                <Box key={ev.revision}>
                  <Typography fontWeight={600}>
                    {actions[ev.action]} · {ev.actor} · {date(ev.recorded_at)}
                  </Typography>
                  {ev.action !== 'ASSIGN' && (
                    <Typography whiteSpace="pre-wrap">{ev.note}</Typography>
                  )}
                </Box>
              ))}
              {assign && (
                <>
                  <TextField
                    select
                    required
                    label="Xưởng thực hiện"
                    value={team}
                    onChange={(e) => setTeam(e.target.value)}
                  >
                    {queue.teams.map((t) => (
                      <MenuItem key={t.id} value={t.id}>
                        {t.name}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    required
                    type="date"
                    label="Hạn hoàn thành"
                    InputLabelProps={{ shrink: true }}
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                  />
                </>
              )}
              {!!ticket.actions.length && (
                <>
                  <TextField
                    multiline
                    minRows={2}
                    inputProps={{ maxLength: 4000 }}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    label={
                      assign
                        ? 'Nội dung giao việc'
                        : ticket.stage === 'INSPECTION'
                        ? 'Kết luận nghiệm thu hoặc lý do làm lại'
                        : ticket.stage === 'ASSIGNED'
                        ? 'Ghi chú khi bắt đầu (nếu có)'
                        : 'Tiến độ hoặc kết quả thực hiện'
                    }
                  />
                  <Stack direction="row" spacing={1}>
                    {ticket.actions.map((a) => (
                      <Button
                        key={a}
                        variant="contained"
                        color={a === 'REWORK' ? 'warning' : 'primary'}
                        disabled={
                          busy ||
                          (a !== 'START' && !note.trim()) ||
                          (assign && (!team || !deadline))
                        }
                        onClick={() => save(a)}
                      >
                        {actions[a]}
                      </Button>
                    ))}
                  </Stack>
                </>
              )}
            </Stack>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
