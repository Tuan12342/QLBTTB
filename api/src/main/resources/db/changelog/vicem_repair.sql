--liquibase formatted sql
--changeset vicem:repair-1
CREATE TABLE vicem_repair (
    request_id bigint PRIMARY KEY REFERENCES request(id),
    team_id bigint NOT NULL REFERENCES team(id),
    deadline date NOT NULL,
    instructions text NOT NULL,
    stage varchar(20) NOT NULL CHECK (stage IN ('ASSIGNED','ACTIVE','INSPECTION','DONE')),
    revision integer NOT NULL
);
CREATE TABLE vicem_repair_event (
    request_id bigint NOT NULL REFERENCES vicem_repair(request_id),
    revision integer NOT NULL,
    action varchar(20) NOT NULL,
    actor_id bigint NOT NULL REFERENCES own_user(id),
    actor text NOT NULL,
    note text NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY(request_id, revision)
);
CREATE INDEX vicem_repair_team_idx ON vicem_repair(team_id);
