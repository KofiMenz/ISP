# FreeRADIUS — MindsEYE ISP Billing

Configuration for the FreeRADIUS service defined in `docker-compose.yml`
(profile: `radius`).

## Files

- `clients.conf` — NAS clients (routers) allowed to send RADIUS packets.
  Each entry needs the router's IP and the shared secret stored (encrypted)
  in `RadiusNas.secretEnc`.
- `mods-available/sql` — SQL module pointing at the PostgreSQL `radcheck`,
  `radreply`, `radusergroup`, `radgroupcheck`, `radgroupreply`,
  `radacct`, and `radpostauth` tables.
- `sites-available/mindeye` — virtual server handling authentication,
  authorization and accounting for the `mindeye` realm.

## Schema

The standard FreeRADIUS SQL schema is provisioned by
`infrastructure/freeradius/sql/schema.sql` (applied manually or via migration
in a later phase once the RADIUS module lands).

## Enabling

```powershell
docker compose --profile radius up -d
docker compose exec freeradius freeradius -XC   # config check
```

Do not expose UDP 1812/1813 publicly without firewall rules restricting
them to known NAS IP addresses.
