-- Remove hashed_password from group_members_expanded and re-enable protection
-- against modifying or deleting system users.

DROP VIEW group_members_expanded;

CREATE VIEW group_members_expanded AS
 WITH all_members AS (
         SELECT group_members.user_id,
            group_members.group_id
           FROM group_members
        UNION
         SELECT organization_members.user_id,
            organization_members.organization_id AS group_id
           FROM organization_members
        )
 SELECT users.id AS user_id,
    users.email AS user_email,
    users.username AS user_username,
    users.created_at AS user_created_at,
    users.updated_at AS user_updated_at,
    users.status AS user_status,
    users.rbac_roles AS user_rbac_roles,
    users.login_type AS user_login_type,
    users.avatar_url AS user_avatar_url,
    users.deleted AS user_deleted,
    users.last_seen_at AS user_last_seen_at,
    users.quiet_hours_schedule AS user_quiet_hours_schedule,
    users.name AS user_name,
    users.github_com_user_id AS user_github_com_user_id,
    users.is_system AS user_is_system,
    users.is_service_account AS user_is_service_account,
    groups.organization_id,
    groups.name AS group_name,
    all_members.group_id
   FROM ((all_members
     JOIN users ON ((users.id = all_members.user_id)))
     JOIN groups ON ((groups.id = all_members.group_id)))
  WHERE (users.deleted = false);

COMMENT ON VIEW group_members_expanded IS 'Joins group members with user information, organization ID, group name. Includes both regular group members and organization members (as part of the "Everyone" group).';

CREATE OR REPLACE FUNCTION protect_system_users()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
	IF OLD.is_system THEN
		IF TG_OP = 'UPDATE' AND (to_jsonb(OLD) - ARRAY['last_seen_at', 'updated_at']) = (to_jsonb(NEW) - ARRAY['last_seen_at', 'updated_at']) THEN
			RETURN NEW;
		END IF;
		RAISE EXCEPTION 'Cannot modify or delete system users';
	END IF;
	IF TG_OP = 'DELETE' THEN
		RETURN OLD;
	END IF;
	RETURN NEW;
END;
$$;

CREATE TRIGGER trigger_protect_system_users
BEFORE UPDATE OR DELETE ON users
FOR EACH ROW
WHEN (OLD.is_system = true)
EXECUTE FUNCTION protect_system_users();
