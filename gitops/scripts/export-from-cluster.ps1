<#
.SYNOPSIS
  Dumps Learn's two schemas from the AIO cluster Postgres into plain SQL files, for gitops/scripts/restore.sh.
.DESCRIPTION
  Read-only on the cluster: pg_dump runs inside the Postgres pod, writes to its /tmp, and kubectl cp copies the file
  out (this keeps the file byte-exact; PowerShell redirection would re-encode it). The temp files in the pod are removed.
  The dumps contain learners' accounts and progress (personal data): keep them off shared drives and delete them
  after the restore.
.EXAMPLE
  ./export-from-cluster.ps1 -OutDir D:\learn-cutover
#>
param(
  [Parameter(Mandatory)] [string] $OutDir,
  [string] $Namespace = 'aio-validation',
  [string] $Pod = 'postgres-rehearsal-0',
  [string] $Database = 'aio_rehearsal'
)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force $OutDir | Out-Null

foreach ($schema in 'sarvaikam', 'sarvaikam_reels') {
  $remote = "/tmp/learn-$schema.sql"
  kubectl -n $Namespace exec $Pod -- sh -c "pg_dump -U `$POSTGRES_USER -d $Database -n $schema --no-owner --no-privileges -f $remote"
  if ($LASTEXITCODE) { throw "pg_dump of $schema failed" }
  kubectl -n $Namespace cp "${Pod}:$remote" (Join-Path $OutDir "$schema.sql")
  if ($LASTEXITCODE) { throw "copy of $schema failed" }
  kubectl -n $Namespace exec $Pod -- rm -f $remote
  $f = Get-Item (Join-Path $OutDir "$schema.sql")
  "{0}: {1:N0} KB" -f $f.Name, ($f.Length / 1KB)
}
