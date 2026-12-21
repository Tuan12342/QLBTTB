package com.grash.controller;

import com.grash.exception.CustomException;
import com.grash.model.User;
import com.grash.model.enums.PermissionEntity;
import com.grash.model.enums.RoleCode;
import com.grash.security.CurrentUser;
import com.grash.service.WorkshopReviewService;
import com.grash.service.WorkshopReviewService.Profile;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/vicem/repairs")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ROLE_CLIENT')")
public class VicemRepairController {
    private final JdbcTemplate db;
    private final WorkshopReviewService reviews;

    private static final String QUERY = """
        SELECT r.id,r.custom_id,r.title,r.description,r.review_team_id,r.review_team_name,
               r.workshop_signed_by,r.workshop_signed_at,r.engineering_signed_by,r.engineering_signed_at,
               a.custom_id AS asset_code,a.name AS asset_name,u.email AS author,r.created_at,
               v.team_id,t.name AS executor,to_char(v.deadline,'YYYY-MM-DD') AS deadline,v.instructions,
               coalesce(v.stage,'DISPATCH') AS stage,coalesce(v.revision,0) AS revision
        FROM request r LEFT JOIN vicem_repair v ON v.request_id=r.id
        LEFT JOIN team t ON t.id=v.team_id
        LEFT JOIN asset a ON a.id=r.asset_id AND a.company_id=r.company_id
        LEFT JOIN own_user u ON u.id=r.created_by
        WHERE r.company_id=? AND r.review_team_id IS NOT NULL AND r.workshop_signed_at IS NOT NULL
          AND r.engineering_signed_at IS NOT NULL AND NOT r.cancelled AND r.work_order_id IS NULL
          AND (? OR r.review_team_id=? OR v.team_id=?)
        """;

    private List<Map<String,Object>> tickets(User user, Profile p, Long id, boolean lock) {
        if (!user.getRole().getViewPermissions().contains(PermissionEntity.REQUESTS))
            throw new CustomException("Không có quyền xem phiếu",HttpStatus.FORBIDDEN);
        boolean all = p.engineering() || user.getRole().getCode()==RoleCode.ADMIN;
        Long team = p.supervisor() || p.duty().equals("ORIGIN") ? p.teamId() : null;
        var rows = db.queryForList(QUERY + " AND (CAST(? AS bigint) IS NULL OR r.id=?) ORDER BY r.id DESC"
                        + (lock ? " FOR UPDATE OF r" : ""),
                user.getCompany().getId(),all,team,team,id,id);
        rows.forEach(row -> row.put("actions",actions(row,p)));
        return rows;
    }

    private List<String> actions(Map<String,Object> row, Profile p) {
        boolean worker = p.duty().equals("ORIGIN") && p.teamId().equals(row.get("team_id"));
        boolean inspector = p.supervisor() && p.teamId().equals(row.get("review_team_id"));
        return switch ((String)row.get("stage")) {
            case "DISPATCH" -> p.engineering() ? List.of("ASSIGN") : List.of();
            case "ASSIGNED" -> worker ? List.of("START") : List.of();
            case "ACTIVE" -> worker ? List.of("REPORT","SUBMIT") : List.of();
            case "INSPECTION" -> inspector ? List.of("ACCEPT","REWORK") : List.of();
            default -> List.of();
        };
    }

    private List<Map<String,Object>> teams(User user) {
        return db.queryForList("""
            SELECT DISTINCT t.id,t.name FROM team t JOIN workshop_reviewer w ON w.team_id=t.id
            JOIN own_user u ON u.id=w.user_id AND u.company_id=t.company_id
            JOIN t_team_user_associations m ON m.id_team=t.id AND m.id_user=u.id
            WHERE t.company_id=? AND w.duty='ORIGIN' AND u.enabled AND u.enabled_in_subscription
            ORDER BY t.name
            """,user.getCompany().getId());
    }

    @GetMapping
    public Map<String,Object> list(@CurrentUser User user) {
        Profile p = reviews.profile(user);
        return Map.of("tickets",tickets(user,p,null,false),"teams",p.engineering()?teams(user):List.of());
    }

    @GetMapping("/{id}")
    public Map<String,Object> detail(@PathVariable Long id, @CurrentUser User user) {
        var row = tickets(user,reviews.profile(user),id,false).stream().findFirst()
                .orElseThrow(() -> new CustomException("Không tìm thấy phiếu đã duyệt",HttpStatus.NOT_FOUND));
        return Map.of("ticket",row,"events",db.queryForList("""
                SELECT revision,action,actor,note,recorded_at FROM vicem_repair_event
                WHERE request_id=? AND revision<=? ORDER BY revision
                """,id,row.get("revision")));
    }

    public record Command(String action, Integer revision, String note, Long teamId, LocalDate deadline) {}

    @PostMapping("/{id}")
    @Transactional
    public Map<String,Object> update(@PathVariable Long id,@RequestBody Command cmd,@CurrentUser User user) {
        Profile p = reviews.profile(user);
        var row = tickets(user,p,id,true).stream().findFirst()
                .orElseThrow(() -> new CustomException("Không tìm thấy phiếu đã duyệt",HttpStatus.NOT_FOUND));
        if (!row.get("revision").equals(cmd.revision()))
            throw new CustomException("Phiếu đã thay đổi. Hãy tải lại.",HttpStatus.CONFLICT);
        if (cmd.action()==null || !actions(row,p).contains(cmd.action()))
            throw new CustomException("Không được thực hiện thao tác này ở bước hiện tại",HttpStatus.FORBIDDEN);
        String note = cmd.note()==null ? "" : cmd.note().strip();
        if (note.length()>4000 || (note.isEmpty() && !"START".equals(cmd.action())))
            throw new CustomException("Nhập nội dung từ 1 đến 4000 ký tự",HttpStatus.BAD_REQUEST);
        int revision = cmd.revision()+1;
        if ("ASSIGN".equals(cmd.action())) {
            if (cmd.deadline()==null || cmd.deadline().isBefore(LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")))
                    || teams(user).stream().noneMatch(t -> t.get("id").equals(cmd.teamId())))
                throw new CustomException("Kiểm tra xưởng thực hiện và hạn hoàn thành",HttpStatus.BAD_REQUEST);
            db.update("""
                INSERT INTO vicem_repair(request_id,team_id,deadline,instructions,stage,revision)
                VALUES (?,?,?,?,'ASSIGNED',1)
                """,id,cmd.teamId(),cmd.deadline(),note);
        } else {
            String stage = switch (cmd.action()) {
                case "SUBMIT" -> "INSPECTION";
                case "ACCEPT" -> "DONE";
                default -> "ACTIVE";
            };
            if (db.update("UPDATE vicem_repair SET stage=?,revision=? WHERE request_id=? AND revision=?",
                    stage,revision,id,cmd.revision())!=1)
                throw new CustomException("Phiếu đã thay đổi. Hãy tải lại.",HttpStatus.CONFLICT);
        }
        db.update("""
            INSERT INTO vicem_repair_event(request_id,revision,action,actor_id,actor,note)
            VALUES (?,?,?,?,?,?)
            """,id,revision,cmd.action(),user.getId(),user.getEmail(),note);
        return detail(id,user);
    }
}
