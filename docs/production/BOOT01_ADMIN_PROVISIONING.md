# BOOT-01: explicit first-admin provisioning (PostgreSQL)

The server does not automatically create an admin on a fresh migrated database. Use the operator-only CLI after migrations. It is not a public endpoint or startup hook. Existing accounts are never promoted, overwritten, or reset. The database must use the migrated `public.users` schema.

## Operator procedure

1. Verify the intended database endpoint and name, migration state, and authorized operator access. Use a narrowly scoped provisioning DB credential with SELECT/INSERT and required table-lock privileges; follow the deployment TLS policy.
2. Inject `BOOTSTRAP_DATABASE_URL` and `BOOTSTRAP_EXPECTED_DATABASE` from the approved secret/configuration source into the current process. No `.env` is loaded automatically. Do not place credentials in shell history or command arguments.
3. From the backend directory, run `node scripts/bootstrap-admin.cjs --confirm-first-admin` with JSON containing `email` and `password` supplied on stdin. Use the secret manager or secure interactive input. Password: at least 16 characters and at most 72 UTF-8 bytes. The CLI stores a cost-12 bcrypt hash, an empty legacy password field, and session version 0.
4. Verify actual login and admin access, record the operator action in the deployment audit trail, and clear temporary credentials. Do not rerun to recover access; use the approved recovery process.

Example PowerShell (DB variables must already be securely configured):

```powershell
$email = Read-Host "First admin email"
$secure = Read-Host "First admin password" -AsSecureString
$plain = [System.Net.NetworkCredential]::new("", $secure).Password
try {
    @{email=$email;password=$plain} | ConvertTo-Json -Compress | node scripts/bootstrap-admin.cjs --confirm-first-admin
    if ($LASTEXITCODE -ne 0) { throw "Admin bootstrap refused or failed" }
} finally {
    Remove-Variable plain,secure -ErrorAction SilentlyContinue
    Remove-Item Env:BOOTSTRAP_DATABASE_URL,Env:BOOTSTRAP_EXPECTED_DATABASE -ErrorAction SilentlyContinue
}
```

Use UTF-8 stdin for non-ASCII credentials (PowerShell 7 recommended). Exit 0: created; 2: invalid configuration or input; 3: existing admin or email conflict; 1: runtime failure. The DB table lock serializes competing bootstrap attempts. No DB audit-event insertion is implemented; retain the CLI receipt and operator audit record. The CLI does not replace credential rotation or account recovery.

## Local verification

Disposable PostgreSQL and the existing exact REC-08 backend image were used. The new script was copied into the disposable container only. The image was not rebuilt or promoted. Existing production-like containers were not modified. The following run passed: ade8ace69820. Evidence: `boot01-ade8ace69820.json` in the external DeepSea-Security-Reports directory.

Hosted/operator execution and final release-image inclusion remain to be verified.
