$ErrorActionPreference = 'Stop'
$project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
$inputDir = Join-Path $project 'test-results/lc-07/mirror'
$office = New-Object -ComObject Excel.Application
$office.Visible = $false
$office.DisplayAlerts = $false
$office.AutomationSecurity = 3
$observations = @()
try {
    foreach ($profile in @('profile-a','profile-b')) {
        foreach ($role in @('TOOLS','LOANS')) {
            $inputPath = (Resolve-Path -LiteralPath (Join-Path $inputDir "$profile/$role.DBF")).Path
            $workbook = $null
            $timer = [Diagnostics.Stopwatch]::StartNew()
            try {
                $workbook = $office.Workbooks.Open($inputPath,0,$true)
                $range = $workbook.Worksheets.Item(1).UsedRange
                $grid = $range.Value2
                if ($range.Count -lt 2) { throw 'Excel did not supply a table.' }
                $head = @(
                    for ($col = 1; $col -le $range.Columns.Count; $col++) { [string]$grid[1,$col] }
                )
                $rows = @(
                    for ($r = 2; $r -le $range.Rows.Count; $r++) {
                        $row = [ordered]@{}
                        for ($c = 1; $c -le $range.Columns.Count; $c++) { $row[$head[$c-1]] = $grid[$r,$c] }
                        [pscustomobject]$row
                    }
                )
                $observations += [ordered]@{ profile = $profile; role = $role; version = [string]$office.Version
                    opened = $true; readSeconds = [Math]::Round($timer.Elapsed.TotalSeconds,3); fields = $head; rows = $rows }
            } catch {
                $observations += [ordered]@{ profile = $profile; role = $role; version = [string]$office.Version
                    opened = $false; readSeconds = [Math]::Round($timer.Elapsed.TotalSeconds,3); error = $_.Exception.Message }
            } finally {
                if ($null -ne $workbook) { $workbook.Close($false) }
            }
        }
    }
} finally {
    $office.Quit()
    [void][Runtime.InteropServices.Marshal]::ReleaseComObject($office)
}
$output = Join-Path $project 'test-results/lc-07/excel.json'
$observations | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $output -Encoding utf8NoBOM
foreach ($item in $observations) {
    if ($item.opened) {
        Write-Output "$($item.profile) $($item.role): $($item.rows.Count) rows, fields $($item.fields -join ', ')"
    } else {
        Write-Output "$($item.profile) $($item.role): refused, $($item.error)"
    }
}
