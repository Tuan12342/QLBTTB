package com.grash.service;

import com.grash.exception.CustomException;
import com.grash.model.Notification;
import com.grash.model.Request;
import com.grash.model.User;
import com.grash.model.enums.NotificationType;
import com.grash.model.enums.PermissionEntity;
import com.grash.repository.RequestRepository;
import com.grash.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Date;
import java.util.List;
import java.util.Objects;

@Service
@RequiredArgsConstructor
public class WorkshopReviewService {
    private final JdbcTemplate jdbc;
    private final UserRepository users;
    private final RequestRepository requests;
    private final NotificationService notifications;

    public record Profile(String duty, Long teamId, String teamName) {
        public boolean supervisor() { return duty.equals("FOREMAN") || duty.equals("DEPUTY"); }
        public boolean engineering() { return duty.equals("ENGINEERING"); }
        public boolean canRead(Request r) {
            return r.getReviewTeamId() != null && (supervisor() && teamId.equals(r.getReviewTeamId())
                    || engineering() && r.getWorkshopSignedAt() != null);
        }
    }

    public Profile profile(User user) {
        List<Profile> rows = jdbc.query("""
            SELECT w.duty, w.team_id, t.name, a.id_user IS NOT NULL
            FROM workshop_reviewer w JOIN team t ON t.id=w.team_id
            LEFT JOIN t_team_user_associations a ON a.id_team=t.id AND a.id_user=w.user_id
            WHERE w.user_id=? AND t.company_id=?
            """, (rs, i) -> {
            if (!rs.getBoolean(4)) throw new CustomException("Cần kiểm tra lại nhóm duyệt", HttpStatus.FORBIDDEN);
            return new Profile(rs.getString(1),rs.getLong(2),rs.getString(3));
        }, user.getId(), user.getCompany().getId());
        return rows.isEmpty() ? new Profile("STANDARD",null,null) : rows.get(0);
    }

    public void route(Request r, User user) {
        Profile p = profile(user);
        if (p.duty().equals("STANDARD")) return;
        if (!p.duty().equals("ORIGIN"))
            throw new CustomException("Dùng tài khoản kỹ thuật viên xưởng để lập phiếu", HttpStatus.FORBIDDEN);
        r.setReviewTeamId(p.teamId());
        r.setReviewTeamName(p.teamName());
        r.setWorkOrder(null);
        r.setCancelled(false);
    }

    public void notifyNext(Request r, boolean engineering) {
        List<Long> ids = jdbc.queryForList("""
            SELECT DISTINCT u.id FROM workshop_reviewer w JOIN own_user u ON u.id=w.user_id
            JOIN t_team_user_associations a ON a.id_team=w.team_id AND a.id_user=u.id
            JOIN team t ON t.id=a.id_team AND t.company_id=u.company_id
            WHERE u.company_id=? AND u.enabled AND u.enabled_in_subscription
              AND ((? AND w.duty='ENGINEERING') OR (NOT ? AND w.team_id=? AND w.duty IN ('FOREMAN','DEPUTY')))
            """, Long.class, r.getCompany().getId(), engineering, engineering, r.getReviewTeamId());
        if (ids.isEmpty()) throw new CustomException("Chưa cấu hình người nhận phiếu", HttpStatus.CONFLICT);
        send(ids, r, engineering ? "Chờ Phòng Kỹ thuật duyệt" : "Chờ quản đốc hoặc phó quản đốc duyệt");
    }

    private void send(List<Long> ids, Request r, String action) {
        String message = action + " · " + r.getCustomId() + " · " + r.getReviewTeamName();
        notifications.createMultiple(users.findAllById(ids).stream()
                .map(u -> new Notification(message, u, NotificationType.REQUEST, r.getId())).toList(), false, action);
    }

    public void checkEdit(Request r, User user) {
        if (!user.getCompany().getId().equals(r.getCompany().getId())
                || !user.getRole().getViewPermissions().contains(PermissionEntity.REQUESTS))
            throw new CustomException("Bạn không có quyền sửa phiếu này", HttpStatus.FORBIDDEN);
        if (r.isCancelled() || r.getWorkOrder()!=null || r.getEngineeringSignedAt()!=null)
            throw new CustomException("Phiếu đã khóa, không thể chỉnh sửa", HttpStatus.CONFLICT);
        Profile p = profile(user);
        boolean beforeWorkshop = r.getWorkshopSignedAt()==null;
        boolean author = Objects.equals(r.getCreatedBy(), user.getId());
        boolean allowed = beforeWorkshop
                ? author || (p.supervisor() && p.teamId().equals(r.getReviewTeamId()))
                : !author && p.engineering();
        if (!allowed)
            throw new CustomException("Bạn không được sửa phiếu ở cấp duyệt hiện tại", HttpStatus.FORBIDDEN);
    }

    @Transactional
    public Request sign(Long id, String stage, User user) {
        Request r = requests.findByIdForUpdate(id)
                .orElseThrow(() -> new CustomException("Không tìm thấy yêu cầu", HttpStatus.NOT_FOUND));
        Profile p = profile(user);
        boolean first = stage.equals("workshop");
        if (!user.getCompany().getId().equals(r.getCompany().getId()) || r.getReviewTeamId()==null
                || !user.getRole().getViewPermissions().contains(PermissionEntity.REQUESTS)
                || Objects.equals(user.getId(),r.getCreatedBy())
                || !(first ? p.supervisor() && p.teamId().equals(r.getReviewTeamId())
                              : stage.equals("engineering") && p.engineering()))
            throw new CustomException("Bạn không có quyền duyệt ở cấp này", HttpStatus.FORBIDDEN);
        if (r.isCancelled() || r.getWorkOrder()!=null || r.getEngineeringSignedAt()!=null
                || first != (r.getWorkshopSignedAt()==null))
            throw new CustomException("Phiếu không ở bước duyệt này", HttpStatus.CONFLICT);
        String signer = user.getFullName() + " (" + user.getEmail() + ")";
        if (first) {
            r.setWorkshopSignedBy(signer);
            r.setWorkshopSignedAt(new Date());
            notifyNext(r,true);
        } else {
            r.setEngineeringSignedBy(signer);
            r.setEngineeringSignedAt(new Date());
            send(List.of(r.getCreatedBy()),r,"Phòng Kỹ thuật đã duyệt");
        }
        return requests.saveAndFlush(r);
    }
}
