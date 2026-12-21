--liquibase formatted sql
--changeset vicem:workshop-review-1
CREATE TABLE workshop_reviewer (
    user_id bigint PRIMARY KEY REFERENCES own_user(id) ON DELETE CASCADE,
    team_id bigint NOT NULL REFERENCES team(id),
    duty varchar(20) NOT NULL CHECK (duty IN ('ORIGIN','FOREMAN','DEPUTY','ENGINEERING'))
);
ALTER TABLE request
    ADD COLUMN review_team_id bigint REFERENCES team(id),
    ADD COLUMN review_team_name text,
    ADD COLUMN workshop_signed_by text,
    ADD COLUMN workshop_signed_at timestamp,
    ADD COLUMN engineering_signed_by text,
    ADD COLUMN engineering_signed_at timestamp,
    ADD CONSTRAINT review_order CHECK (
        (workshop_signed_by IS NULL) = (workshop_signed_at IS NULL)
        AND (engineering_signed_by IS NULL) = (engineering_signed_at IS NULL)
        AND (engineering_signed_at IS NULL OR workshop_signed_at IS NOT NULL)
        AND (review_team_id IS NULL OR work_order_id IS NULL OR engineering_signed_at IS NOT NULL)
    );
CREATE INDEX ix_request_workshop ON request(company_id,review_team_id,id);
