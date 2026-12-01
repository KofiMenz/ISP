-- ============================================================================
-- FreeRADIUS standard PostgreSQL schema (subset required by mods-available/sql)
-- Apply once to the mindeye_isp database before enabling the radius profile.
-- ============================================================================

CREATE TABLE IF NOT EXISTS radcheck (
    id            SERIAL PRIMARY KEY,
    username      VARCHAR(64) NOT NULL DEFAULT '',
    attribute     VARCHAR(64) NOT NULL DEFAULT '',
    op            VARCHAR(2)  NOT NULL DEFAULT '==',
    value         VARCHAR(253) NOT NULL DEFAULT '',
    CONSTRAINT radcheck_username_key UNIQUE (username, attribute, op)
);
CREATE INDEX IF NOT EXISTS radcheck_username ON radcheck (username);

CREATE TABLE IF NOT EXISTS radreply (
    id            SERIAL PRIMARY KEY,
    username      VARCHAR(64) NOT NULL DEFAULT '',
    attribute     VARCHAR(64) NOT NULL DEFAULT '',
    op            VARCHAR(2)  NOT NULL DEFAULT '=',
    value         VARCHAR(253) NOT NULL DEFAULT '',
    CONSTRAINT radreply_username_key UNIQUE (username, attribute, op)
);
CREATE INDEX IF NOT EXISTS radreply_username ON radreply (username);

CREATE TABLE IF NOT EXISTS radusergroup (
    id            SERIAL PRIMARY KEY,
    username      VARCHAR(64) NOT NULL DEFAULT '',
    groupname     VARCHAR(64) NOT NULL DEFAULT '',
    priority      INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT radusergroup_username_key UNIQUE (username)
);
CREATE INDEX IF NOT EXISTS radusergroup_username ON radusergroup (username);

CREATE TABLE IF NOT EXISTS radgroupcheck (
    id            SERIAL PRIMARY KEY,
    groupname     VARCHAR(64) NOT NULL DEFAULT '',
    attribute     VARCHAR(64) NOT NULL DEFAULT '',
    op            VARCHAR(2)  NOT NULL DEFAULT '==',
    value         VARCHAR(253) NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS radgroupcheck_groupname ON radgroupcheck (groupname);

CREATE TABLE IF NOT EXISTS radgroupreply (
    id            SERIAL PRIMARY KEY,
    groupname     VARCHAR(64) NOT NULL DEFAULT '',
    attribute     VARCHAR(64) NOT NULL DEFAULT '',
    op            VARCHAR(2)  NOT NULL DEFAULT '=',
    value         VARCHAR(253) NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS radgroupreply_groupname ON radgroupreply (groupname);

CREATE TABLE IF NOT EXISTS radacct (
    radacctid              BIGSERIAL PRIMARY KEY,
    acctsessionid          VARCHAR(64) NOT NULL DEFAULT '',
    acctuniqueid           VARCHAR(32) NOT NULL DEFAULT '',
    username               VARCHAR(64) NOT NULL DEFAULT '',
    realm                  VARCHAR(64) DEFAULT '',
    nasipaddress           INET NOT NULL DEFAULT '0.0.0.0',
    nasportid              VARCHAR(15) DEFAULT NULL,
    nasporttype            VARCHAR(32) DEFAULT NULL,
    acctstarttime          TIMESTAMPTZ DEFAULT NULL,
    acctstoptime           TIMESTAMPTZ DEFAULT NULL,
    acctsessiontime        BIGINT DEFAULT NULL,
    acctauthentic         VARCHAR(32) DEFAULT NULL,
    connectinfo_start      VARCHAR(128) DEFAULT NULL,
    connectinfo_stop       VARCHAR(128) DEFAULT NULL,
    acctinputoctets        BIGINT DEFAULT NULL,
    acctoutputoctets       BIGINT DEFAULT NULL,
    calledstationid        VARCHAR(50) DEFAULT NULL,
    callingstationid       VARCHAR(50) DEFAULT NULL,
    acctterminatecause     VARCHAR(32) DEFAULT NULL,
    servicetype            VARCHAR(32) DEFAULT NULL,
    framedprotocol         VARCHAR(32) DEFAULT NULL,
    framedipaddress        INET DEFAULT NULL,
    framedipv6address      INET DEFAULT NULL,
    framedipv6prefix       INET DEFAULT NULL,
    framedinterfaceid      VARCHAR(44) DEFAULT NULL,
    delegatedipv6prefix    INET DEFAULT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS radacct_acctuniqueid ON radacct (acctuniqueid);
CREATE INDEX IF NOT EXISTS radacct_session ON radacct (acctsessionid);
CREATE INDEX IF NOT EXISTS radacct_username ON radacct (username);
CREATE INDEX IF NOT EXISTS radacct_start ON radacct (acctstarttime);

CREATE TABLE IF NOT EXISTS radpostauth (
    id            BIGSERIAL PRIMARY KEY,
    username      VARCHAR(64) NOT NULL DEFAULT '',
    pass          VARCHAR(128) DEFAULT NULL,
    reply         VARCHAR(32) DEFAULT NULL,
    authdate      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    class         VARCHAR(64) DEFAULT NULL
);
CREATE INDEX IF NOT EXISTS radpostauth_username ON radpostauth (username);
CREATE INDEX IF NOT EXISTS radpostauth_authdate ON radpostauth (authdate);

-- Grant the application DB user access (adjust role name as needed)
-- GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO mindeye;
-- GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO mindeye;
